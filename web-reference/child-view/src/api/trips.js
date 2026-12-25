import { supabase } from './supabaseClient';
import { calendarEventsAPI } from './calendarEvents';
import { eachDayOfInterval, parseISO, format } from 'date-fns';
import { logHouseholdAction } from './auditLog';

export const tripsAPI = {
  async getTrips(profileId) {
    const { data, error } = await supabase
      .from('trips')
      .select(`
        *,
        trip_participants (
          id,
          child_profile_id,
          stars_banked,
          child_profiles (
            id,
            child_name,
            display_name,
            avatar_url
          )
        )
      `)
      .eq('profile_id', profileId)
      .order('start_date', { ascending: false });

    if (error) throw error;
    return data;
  },

  async getActiveTrips(profileId) {
    const { data, error } = await supabase
      .from('trips')
      .select(`
        *,
        trip_participants (
          id,
          child_profile_id,
          stars_banked,
          child_profiles (
            id,
            child_name,
            display_name,
            avatar_url
          )
        )
      `)
      .eq('profile_id', profileId)
      .eq('status', 'active')
      .lte('start_date', format(new Date(), 'yyyy-MM-dd'))
      .gte('end_date', format(new Date(), 'yyyy-MM-dd'))
      .order('start_date', { ascending: true });

    if (error) throw error;
    return data;
  },

  // Returns completed trips that have unclaimed (banked_at IS NULL) awards for this child
  async getUnclaimedTripStarsForChild(childProfileId) {
    const { data, error } = await supabase
      .from('trip_star_awards')
      .select(`
        id,
        trip_id,
        stars,
        banked_at,
        trips!inner (
          id,
          name,
          destination,
          color,
          status
        )
      `)
      .eq('child_profile_id', childProfileId)
      .is('banked_at', null)
      .eq('trips.status', 'completed');

    if (error) throw error;

    // Group by trip and sum unclaimed stars
    const tripMap = {};
    for (const award of data || []) {
      const trip = award.trips;
      if (!tripMap[trip.id]) {
        tripMap[trip.id] = { trip, awardIds: [], totalStars: 0 };
      }
      tripMap[trip.id].awardIds.push(award.id);
      tripMap[trip.id].totalStars += award.stars;
    }

    return Object.values(tripMap);
  },

  async getActiveTripsForChild(childProfileId) {
    const { data, error } = await supabase
      .from('trip_participants')
      .select(`
        id,
        child_profile_id,
        stars_banked,
        trips!inner (
          *
        )
      `)
      .eq('child_profile_id', childProfileId)
      .eq('trips.status', 'active')
      .lte('trips.start_date', format(new Date(), 'yyyy-MM-dd'))
      .gte('trips.end_date', format(new Date(), 'yyyy-MM-dd'));

    if (error) throw error;

    // Reshape into trip objects with trip_participants array
    return (data || []).map(p => ({
      ...p.trips,
      trip_participants: [{ id: p.id, child_profile_id: p.child_profile_id, stars_banked: p.stars_banked }],
    }));
  },

  async getTripById(tripId) {
    const { data, error } = await supabase
      .from('trips')
      .select(`
        *,
        trip_participants (
          id,
          child_profile_id,
          stars_banked,
          child_profiles (
            id,
            child_name,
            display_name,
            avatar_url
          )
        ),
        trip_star_awards (
          id,
          child_profile_id,
          stars,
          reason,
          awarded_at
        )
      `)
      .eq('id', tripId)
      .maybeSingle();

    if (error) throw error;
    return data;
  },

  async createTrip(profileId, tripData) {
    // Insert the trip record
    const { data: trip, error: tripError } = await supabase
      .from('trips')
      .insert({
        profile_id: profileId,
        name: tripData.name,
        destination: tripData.destination || null,
        start_date: tripData.start_date,
        end_date: tripData.end_date,
        status: 'active',
        stars_enabled: tripData.stars_enabled !== false,
        color: tripData.color || '#f59e0b',
        notes: tripData.notes || null,
      })
      .select()
      .single();

    if (tripError) throw tripError;

    // Insert participants
    if (tripData.participant_child_ids?.length > 0) {
      const { error: partError } = await supabase
        .from('trip_participants')
        .insert(
          tripData.participant_child_ids.map(childId => ({
            trip_id: trip.id,
            child_profile_id: childId,
          }))
        );
      if (partError) throw partError;
    }

    // Generate one calendar_event per day of the trip
    await this._generateTripCalendarEvents(profileId, trip, tripData.participant_child_ids || []);

    return trip;
  },

  async updateTrip(tripId, profileId, tripData) {
    const { data: trip, error: tripError } = await supabase
      .from('trips')
      .update({
        name: tripData.name,
        destination: tripData.destination || null,
        start_date: tripData.start_date,
        end_date: tripData.end_date,
        stars_enabled: tripData.stars_enabled !== false,
        color: tripData.color || '#f59e0b',
        notes: tripData.notes || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', tripId)
      .select()
      .single();

    if (tripError) throw tripError;

    // Update participants: delete all and re-insert
    await supabase.from('trip_participants').delete().eq('trip_id', tripId);
    if (tripData.participant_child_ids?.length > 0) {
      const { error: partError } = await supabase
        .from('trip_participants')
        .insert(
          tripData.participant_child_ids.map(childId => ({
            trip_id: tripId,
            child_profile_id: childId,
          }))
        );
      if (partError) throw partError;
    }

    // Regenerate calendar events (delete old ones for this trip, create new ones)
    await supabase.from('calendar_events').delete().eq('trip_id', tripId);
    await this._generateTripCalendarEvents(profileId, trip, tripData.participant_child_ids || []);

    return trip;
  },

  async completeTrip(tripId) {
    const { data, error } = await supabase
      .from('trips')
      .update({ status: 'completed', updated_at: new Date().toISOString() })
      .eq('id', tripId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async deleteTrip(tripId) {
    // calendar_events with trip_id will cascade delete
    const { error } = await supabase.from('trips').delete().eq('id', tripId);
    if (error) throw error;
  },

  async awardStars(tripId, childProfileId, stars, reason, awardedBy) {
    const { data, error } = await supabase
      .from('trip_star_awards')
      .insert({
        trip_id: tripId,
        child_profile_id: childProfileId,
        stars,
        reason: reason || null,
        awarded_by: awardedBy,
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async getAwardsForTrip(tripId) {
    const { data, error } = await supabase
      .from('trip_star_awards')
      .select(`
        id,
        trip_id,
        child_profile_id,
        stars,
        reason,
        awarded_by,
        awarded_at,
        banked_at,
        child_profiles (
          id,
          child_name,
          display_name,
          avatar_url
        )
      `)
      .eq('trip_id', tripId)
      .order('awarded_at', { ascending: false });

    if (error) throw error;
    return data;
  },

  async getTripStarTotals(tripId) {
    const { data, error } = await supabase
      .from('trip_star_awards')
      .select('child_profile_id, stars')
      .eq('trip_id', tripId);

    if (error) throw error;

    const totals = {};
    for (const award of data || []) {
      totals[award.child_profile_id] = (totals[award.child_profile_id] || 0) + award.stars;
    }
    return totals;
  },

  // Returns only unbanked star totals per child for a trip
  async getUnbankedStarTotals(tripId) {
    const { data, error } = await supabase
      .from('trip_star_awards')
      .select('child_profile_id, stars')
      .eq('trip_id', tripId)
      .is('banked_at', null);

    if (error) throw error;

    const totals = {};
    for (const award of data || []) {
      totals[award.child_profile_id] = (totals[award.child_profile_id] || 0) + award.stars;
    }
    return totals;
  },

  async bankStarsForChild(tripId, childProfileId, opts = {}) {
    const { profileId = null, actorUserId = null, actorName = null, isAutoBank = false } = opts;

    // Get only unbanked awards for this child on this trip
    const { data: awards, error: awardsError } = await supabase
      .from('trip_star_awards')
      .select('id, stars')
      .eq('trip_id', tripId)
      .eq('child_profile_id', childProfileId)
      .is('banked_at', null);

    if (awardsError) throw awardsError;

    const totalStars = (awards || []).reduce((sum, a) => sum + a.stars, 0);
    if (totalStars <= 0) return { banked: 0 };

    const now = new Date().toISOString();

    // Add to child's stars_balance
    const { data: child, error: childError } = await supabase
      .from('child_profiles')
      .select('stars_balance')
      .eq('id', childProfileId)
      .maybeSingle();

    if (childError) throw childError;

    const newBalance = (child?.stars_balance || 0) + totalStars;
    const { data: updatedChild, error: updateError } = await supabase
      .from('child_profiles')
      .update({ stars_balance: newBalance })
      .eq('id', childProfileId)
      .select('id');

    if (updateError) throw updateError;
    if (!updatedChild || updatedChild.length === 0) {
      throw new Error('Permission denied: unable to update star balance. Make sure a parent is logged in.');
    }

    // Stamp all banked awards with banked_at
    const awardIds = awards.map(a => a.id);
    const { data: stampedAwards, error: stampError } = await supabase
      .from('trip_star_awards')
      .update({ banked_at: now })
      .in('id', awardIds)
      .select('id');

    if (stampError) throw stampError;
    if (!stampedAwards || stampedAwards.length === 0) {
      throw new Error('Permission denied: unable to bank trip stars. Make sure a parent is logged in.');
    }

    // Write audit log entry
    if (profileId && actorUserId) {
      const action = isAutoBank ? 'trip_stars_auto_banked' : 'trip_stars_banked';
      logHouseholdAction({
        profileId,
        userId: actorUserId,
        actorName: actorName || 'Unknown',
        action,
        entityType: 'trip',
        entityId: tripId,
        description: isAutoBank
          ? `${totalStars} trip star${totalStars !== 1 ? 's' : ''} auto-banked when trip ended`
          : `${totalStars} trip star${totalStars !== 1 ? 's' : ''} banked`,
        metadata: { stars_banked: totalStars, new_balance: newBalance, child_profile_id: childProfileId },
      });
    }

    return { banked: totalStars, newBalance };
  },

  // Banks all unbanked stars for every participant — used when completing a trip
  async bankAllStarsForTrip(tripId, profileId, actorUserId, actorName) {
    const { data: participants, error } = await supabase
      .from('trip_participants')
      .select('child_profile_id')
      .eq('trip_id', tripId);

    if (error) throw error;

    const results = [];
    for (const p of participants || []) {
      const result = await this.bankStarsForChild(tripId, p.child_profile_id, {
        profileId,
        actorUserId,
        actorName,
        isAutoBank: true,
      });
      if (result.banked > 0) results.push({ childProfileId: p.child_profile_id, ...result });
    }
    return results;
  },

  async _generateTripCalendarEvents(profileId, trip, participantChildIds) {
    const days = eachDayOfInterval({
      start: parseISO(trip.start_date),
      end: parseISO(trip.end_date),
    });

    const events = days.map(day => ({
      profile_id: profileId,
      title: trip.name,
      description: trip.destination ? `Trip to ${trip.destination}` : '',
      event_date: format(day, 'yyyy-MM-dd'),
      all_day: true,
      start_time: null,
      end_time: null,
      assigned_to_child_id: null,
      color: trip.color,
      icon: 'Plane',
      trip_id: trip.id,
    }));

    if (events.length > 0) {
      const { error } = await supabase.from('calendar_events').insert(events);
      if (error) throw error;
    }
  },
};
