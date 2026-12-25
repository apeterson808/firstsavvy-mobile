import { supabase } from './supabaseClient';

export const rewardsAPI = {
  async getRewards(profileId, filters = {}) {
    let query = supabase
      .from('rewards')
      .select('*')
      .eq('profile_id', profileId)
      .eq('is_active', true);

    query = query.order('star_cost', { ascending: true });

    const { data, error } = await query;
    if (error) throw error;
    return data;
  },

  async getRewardsByChild(childId) {
    const { data, error } = await supabase
      .from('rewards')
      .select('*')
      .eq('assigned_to_child_id', childId)
      .eq('is_active', true)
      .order('star_cost', { ascending: true });

    if (error) throw error;
    return data;
  },

  async getRewardById(rewardId) {
    const { data, error } = await supabase
      .from('rewards')
      .select('*')
      .eq('id', rewardId)
      .single();

    if (error) throw error;
    return data;
  },

  async createReward(profileId, rewardData) {
    const { data, error } = await supabase
      .from('rewards')
      .insert({
        profile_id: profileId,
        title: rewardData.title,
        description: rewardData.description,
        star_cost: rewardData.star_cost || 1,
        icon: rewardData.icon,
        color: rewardData.color,
        image_url: rewardData.image_url,
        stock_quantity: rewardData.stock_quantity,
        expires_at: rewardData.expires_at,
        created_by_user_id: rewardData.created_by_user_id,
        assigned_to_child_id: rewardData.assigned_to_child_id,
        status: rewardData.status || 'available',
        metadata: rewardData.metadata,
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async updateReward(rewardId, updates) {
    const { data, error } = await supabase
      .from('rewards')
      .update(updates)
      .eq('id', rewardId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async deleteReward(rewardId) {
    const { error } = await supabase
      .from('rewards')
      .update({ is_active: false })
      .eq('id', rewardId);

    if (error) throw error;
  },

  async redeemReward(childId, rewardId) {
    const { data: child, error: childError } = await supabase
      .from('child_profiles')
      .select('stars_balance')
      .eq('id', childId)
      .single();

    if (childError) throw childError;

    const { data: reward, error: rewardError } = await supabase
      .from('rewards')
      .select('*')
      .eq('id', rewardId)
      .single();

    if (rewardError) throw rewardError;

    if (reward.stock_quantity !== null && reward.stock_quantity <= 0) {
      throw new Error('This goal is out of stock');
    }

    if (reward.expires_at && new Date(reward.expires_at) < new Date()) {
      throw new Error('This goal has expired');
    }

    if ((child.stars_balance || 0) < reward.star_cost) {
      throw new Error('Not enough stars');
    }

    const newBalance = (child.stars_balance || 0) - reward.star_cost;

    const { error: balanceError } = await supabase
      .from('child_profiles')
      .update({ stars_balance: newBalance })
      .eq('id', childId);

    if (balanceError) throw balanceError;

    const { error: redemptionError } = await supabase
      .from('reward_redemptions')
      .insert({
        child_profile_id: childId,
        reward_id: rewardId,
        status: 'fulfilled',
        requested_at: new Date().toISOString(),
        fulfilled_at: new Date().toISOString(),
      });

    if (redemptionError) throw redemptionError;

    await supabase
      .from('rewards')
      .update({
        status: 'redeemed',
        redeemed_at: new Date().toISOString(),
        redeemed_by_child_id: childId,
        times_redeemed: (reward.times_redeemed || 0) + 1,
      })
      .eq('id', rewardId);

    return {
      reward_title: reward.title,
      stars_spent: reward.star_cost,
      new_balance: newBalance,
    };
  },

  async getRedemptions(childId, filters = {}) {
    let query = supabase
      .from('reward_redemptions')
      .select(`
        *,
        rewards (
          title,
          description,
          icon,
          color
        )
      `)
      .eq('child_profile_id', childId);

    if (filters.status) {
      query = query.eq('status', filters.status);
    }

    query = query.order('requested_at', { ascending: false });

    const { data, error } = await query;
    if (error) throw error;
    return data;
  },

  async approveRedemption(redemptionId, userId) {
    const { data, error } = await supabase
      .from('reward_redemptions')
      .update({
        status: 'approved',
        approved_by_user_id: userId,
        approved_at: new Date().toISOString(),
      })
      .eq('id', redemptionId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async rejectRedemption(redemptionId, userId, reason) {
    const { data, error } = await supabase
      .from('reward_redemptions')
      .update({
        status: 'rejected',
        approved_by_user_id: userId,
        approved_at: new Date().toISOString(),
        rejection_reason: reason,
      })
      .eq('id', redemptionId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async fulfillRedemption(redemptionId, userId, notes) {
    const { data, error } = await supabase
      .from('reward_redemptions')
      .update({
        status: 'fulfilled',
        fulfilled_by_user_id: userId,
        fulfilled_at: new Date().toISOString(),
        notes: notes,
      })
      .eq('id', redemptionId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async spendStarsInstantly(childProfileId, stars, itemName, note = null) {
    const { data: child, error: childError } = await supabase
      .from('child_profiles')
      .select('stars_balance')
      .eq('id', childProfileId)
      .single();

    if (childError) throw childError;

    const currentBalance = child.stars_balance || 0;
    if (currentBalance < stars) throw new Error('Not enough stars');

    const newBalance = currentBalance - stars;

    const { error: balanceError } = await supabase
      .from('child_profiles')
      .update({ stars_balance: newBalance })
      .eq('id', childProfileId);

    if (balanceError) throw balanceError;

    const { error: redemptionError } = await supabase
      .from('reward_redemptions')
      .insert({
        child_profile_id: childProfileId,
        reward_id: null,
        status: 'fulfilled',
        requested_at: new Date().toISOString(),
        fulfilled_at: new Date().toISOString(),
        notes: itemName,
        metadata: { instant_spend: true, item_name: itemName, stars_spent: stars, parent_note: note },
      });

    if (redemptionError) throw redemptionError;

    return { stars_spent: stars, new_balance: newBalance, item_name: itemName };
  },

  // Cash in stars: create a pending redemption request. Stars are not deducted until a parent approves.
  async cashInStars(childProfileId, { stars, itemName, storeName, tripId = null }) {
    const { data: child, error: childError } = await supabase
      .from('child_profiles')
      .select('stars_balance')
      .eq('id', childProfileId)
      .single();
    if (childError) throw childError;

    const normalBalance = child.stars_balance || 0;

    let tripStarsAvailable = 0;
    if (tripId) {
      const { data: awards, error: awardsError } = await supabase
        .from('trip_star_awards')
        .select('stars')
        .eq('trip_id', tripId)
        .eq('child_profile_id', childProfileId)
        .is('banked_at', null);
      if (awardsError) throw awardsError;
      tripStarsAvailable = (awards || []).reduce((sum, a) => sum + a.stars, 0);
    }

    const totalAvailable = normalBalance + tripStarsAvailable;
    if (totalAvailable < stars) {
      throw new Error(`Not enough stars. You have ${normalBalance} regular star${normalBalance !== 1 ? 's' : ''}${tripStarsAvailable > 0 ? ` and ${tripStarsAvailable} trip star${tripStarsAvailable !== 1 ? 's' : ''}` : ''}, but need ${stars}.`);
    }

    const starsFromNormal = Math.min(stars, normalBalance);
    const starsFromTrip = stars - starsFromNormal;
    const now = new Date().toISOString();

    const { data, error: redemptionError } = await supabase
      .from('reward_redemptions')
      .insert({
        child_profile_id: childProfileId,
        reward_id: null,
        status: 'pending',
        requested_at: now,
        item_name: itemName,
        store_name: storeName || null,
        stars_from_normal: starsFromNormal,
        stars_from_trip: starsFromTrip,
        trip_id: starsFromTrip > 0 ? tripId : null,
        notes: storeName ? `${itemName} at ${storeName}` : itemName,
        metadata: {
          cash_in: true,
          item_name: itemName,
          store_name: storeName || null,
          stars_spent: stars,
          stars_from_normal: starsFromNormal,
          stars_from_trip: starsFromTrip,
          trip_id: starsFromTrip > 0 ? tripId : null,
        },
      })
      .select()
      .single();
    if (redemptionError) throw redemptionError;

    return { item_name: itemName, store_name: storeName, redemption_id: data.id };
  },

  // Instantly deduct stars (parent-initiated cash-in, no approval needed).
  async cashInStarsInstantly(childProfileId, { stars, itemName, storeName, tripId = null }) {
    const { data: child, error: childError } = await supabase
      .from('child_profiles')
      .select('stars_balance')
      .eq('id', childProfileId)
      .single();
    if (childError) throw childError;

    const normalBalance = child.stars_balance || 0;

    let unbankedAwards = [];
    let tripStarsAvailable = 0;
    if (tripId) {
      const { data: awards, error: awardsError } = await supabase
        .from('trip_star_awards')
        .select('id, stars')
        .eq('trip_id', tripId)
        .eq('child_profile_id', childProfileId)
        .is('banked_at', null)
        .order('awarded_at', { ascending: true });
      if (awardsError) throw awardsError;
      unbankedAwards = awards || [];
      tripStarsAvailable = unbankedAwards.reduce((sum, a) => sum + a.stars, 0);
    }

    const totalAvailable = normalBalance + tripStarsAvailable;
    if (totalAvailable < stars) {
      throw new Error(`Not enough stars. You have ${normalBalance} regular star${normalBalance !== 1 ? 's' : ''}${tripStarsAvailable > 0 ? ` and ${tripStarsAvailable} trip star${tripStarsAvailable !== 1 ? 's' : ''}` : ''}, but need ${stars}.`);
    }

    const starsFromNormal = Math.min(stars, normalBalance);
    const starsFromTrip = stars - starsFromNormal;
    const newNormalBalance = normalBalance - starsFromNormal;
    const now = new Date().toISOString();

    const { error: balanceError } = await supabase
      .from('child_profiles')
      .update({ stars_balance: newNormalBalance })
      .eq('id', childProfileId);
    if (balanceError) throw balanceError;

    if (starsFromTrip > 0 && unbankedAwards.length > 0) {
      let remaining = starsFromTrip;
      const idsToBank = [];
      for (const award of unbankedAwards) {
        if (remaining <= 0) break;
        idsToBank.push(award.id);
        remaining -= award.stars;
      }
      const { error: bankError } = await supabase
        .from('trip_star_awards')
        .update({ banked_at: now })
        .in('id', idsToBank);
      if (bankError) throw bankError;

      const bankedTotal = idsToBank.reduce((sum, id) => {
        const award = unbankedAwards.find(a => a.id === id);
        return sum + (award?.stars || 0);
      }, 0);
      const surplus = bankedTotal - starsFromTrip;
      if (surplus > 0) {
        await supabase.from('child_profiles').update({ stars_balance: newNormalBalance + surplus }).eq('id', childProfileId);
      }
    }

    const { error: redemptionError } = await supabase
      .from('reward_redemptions')
      .insert({
        child_profile_id: childProfileId,
        reward_id: null,
        status: 'fulfilled',
        requested_at: now,
        fulfilled_at: now,
        item_name: itemName,
        store_name: storeName || null,
        stars_from_normal: starsFromNormal,
        stars_from_trip: starsFromTrip,
        trip_id: starsFromTrip > 0 ? tripId : null,
        notes: storeName ? `${itemName} at ${storeName}` : itemName,
        metadata: {
          cash_in: true,
          item_name: itemName,
          store_name: storeName || null,
          stars_spent: stars,
          stars_from_normal: starsFromNormal,
          stars_from_trip: starsFromTrip,
          trip_id: starsFromTrip > 0 ? tripId : null,
        },
      });
    if (redemptionError) throw redemptionError;

    return { stars_spent: stars, item_name: itemName, store_name: storeName };
  },

  // Approve a cash-in redemption: deduct stars and bank trip stars if needed.
  async approveCashIn(redemptionId, userId) {
    const { data: redemption, error: rErr } = await supabase
      .from('reward_redemptions')
      .select('*')
      .eq('id', redemptionId)
      .single();
    if (rErr) throw rErr;

    const stars = redemption.metadata?.stars_spent || 0;
    const starsFromNormal = redemption.stars_from_normal || redemption.metadata?.stars_from_normal || 0;
    const starsFromTrip = redemption.stars_from_trip || redemption.metadata?.stars_from_trip || 0;
    const tripId = redemption.trip_id || redemption.metadata?.trip_id || null;
    const childProfileId = redemption.child_profile_id;

    const { data: child, error: childErr } = await supabase
      .from('child_profiles')
      .select('stars_balance')
      .eq('id', childProfileId)
      .single();
    if (childErr) throw childErr;

    const normalBalance = child.stars_balance || 0;
    if (normalBalance < starsFromNormal) throw new Error('Not enough stars to approve');

    const newBalance = normalBalance - starsFromNormal;
    const { error: balanceErr } = await supabase
      .from('child_profiles')
      .update({ stars_balance: newBalance })
      .eq('id', childProfileId);
    if (balanceErr) throw balanceErr;

    if (starsFromTrip > 0 && tripId) {
      const { data: awards, error: awardsErr } = await supabase
        .from('trip_star_awards')
        .select('id, stars')
        .eq('trip_id', tripId)
        .eq('child_profile_id', childProfileId)
        .is('banked_at', null)
        .order('awarded_at', { ascending: true });
      if (awardsErr) throw awardsErr;

      const now = new Date().toISOString();
      let remaining = starsFromTrip;
      const idsToBank = [];
      for (const award of awards || []) {
        if (remaining <= 0) break;
        idsToBank.push(award.id);
        remaining -= award.stars;
      }
      if (idsToBank.length > 0) {
        const { error: bankErr } = await supabase
          .from('trip_star_awards')
          .update({ banked_at: now })
          .in('id', idsToBank);
        if (bankErr) throw bankErr;

        const bankedTotal = idsToBank.reduce((sum, id) => {
          const award = (awards || []).find(a => a.id === id);
          return sum + (award?.stars || 0);
        }, 0);
        const surplus = bankedTotal - starsFromTrip;
        if (surplus > 0) {
          await supabase.from('child_profiles').update({ stars_balance: newBalance + surplus }).eq('id', childProfileId);
        }
      }
    }

    const { data, error } = await supabase
      .from('reward_redemptions')
      .update({
        status: 'fulfilled',
        approved_by_user_id: userId,
        approved_at: new Date().toISOString(),
        fulfilled_at: new Date().toISOString(),
      })
      .eq('id', redemptionId)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async rejectCashIn(redemptionId, userId, reason) {
    const { data, error } = await supabase
      .from('reward_redemptions')
      .update({
        status: 'rejected',
        approved_by_user_id: userId,
        approved_at: new Date().toISOString(),
        notes: reason || null,
      })
      .eq('id', redemptionId)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async getPendingRedemptions(profileId) {
    const { data, error } = await supabase
      .from('reward_redemptions')
      .select(`
        *,
        child_profiles (
          id,
          child_name,
          avatar_url,
          parent_profile_id
        ),
        rewards (
          title,
          description,
          icon,
          color
        )
      `)
      .eq('child_profiles.parent_profile_id', profileId)
      .eq('status', 'pending')
      .order('requested_at', { ascending: true });

    if (error) throw error;
    return data;
  },
};
