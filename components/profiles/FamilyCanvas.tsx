import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import type { ReactNode } from 'react';
import Svg, { Path } from 'react-native-svg';
import { supabase } from '@/lib/supabase';
import {
  PERSON_NODE_W,
  PERSON_NODE_H,
  COUPLE_NODE_W,
  COUPLE_NODE_H,
  ADD_NODE_W,
  ADD_NODE_H,
  BUSINESS_NODE_W,
  BUSINESS_NODE_H,
  PersonNode,
  CoupleNode,
  AddNode,
  BusinessNode,
} from './CanvasNodes';
import { chooseSides, routeEdge, anchorOf, type Rect, type Side } from './autoRoute';

const H_GAP = 32;
const V_GAP = 100;
const ADD_NODE_GAP = 40;
const CANVAS_PAD = 160;
const SNAP_GRID = 20;
const SAVE_DEBOUNCE_MS = 800;

const SPOUSE_ROLES = ['spouse_partner', 'spouse', 'partner'];

export interface CanvasChild {
  id: string;
  name: string;
  avatarUrl?: string | null;
  stars?: number;
  pending?: number;
}

export interface CanvasMember {
  id: string;
  name: string;
  roleLabel: string;
  avatarUrl?: string | null;
  locked?: boolean;
  isSpouse?: boolean;
}

export interface CanvasInvitation {
  id: string;
  name: string;
  roleLabel: string;
}

export interface CanvasBusiness {
  id: string;
  name: string;
  entityLabel: string;
  ownershipPct: number | null;
  canManage: boolean;
}

interface Props {
  selfProfile: { id: string; name: string; avatarUrl?: string | null } | null;
  householdName: string;
  members: CanvasMember[];
  children: CanvasChild[];
  invitations: CanvasInvitation[];
  businesses: CanvasBusiness[];
  activeProfileId: string | null;
  activeChildId: string | null;
  loading: boolean;
  onOpenProfile: () => void;
  onOpenChild: (child: CanvasChild) => void;
  onOpenMember: (member: CanvasMember) => void;
  onAddProfile: () => void;
  onAcceptInvitation: (invitation: CanvasInvitation) => void;
}

interface PlacedNode {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
  el: ReactNode;
}

interface EdgeSpec {
  id: string;
  sourceKey: string;
  targetKey: string;
  dashed?: boolean;
  label?: string;
}

function snap(v: number) {
  return Math.round(v / SNAP_GRID) * SNAP_GRID;
}

interface SavedPosition {
  node_id: string;
  pos_x: number;
  pos_y: number;
}

export default function FamilyCanvas({
  selfProfile,
  householdName,
  members,
  children,
  invitations,
  businesses,
  activeProfileId,
  activeChildId,
  loading,
  onOpenProfile,
  onOpenChild,
  onOpenMember,
  onAddProfile,
  onAcceptInvitation,
}: Props) {
  const [contentSize, setContentSize] = useState({ w: 0, h: 0 });
  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [positionsLoaded, setPositionsLoaded] = useState(false);
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const saveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const layoutIdRef = useRef('');

  const profileId = selfProfile?.id;

  // ---- Seed layout (web-identical node IDs + geometry) ----
  const { seedNodes, nodeRects, seedEdges } = useMemo(() => {
    const seedNodes: PlacedNode[] = [];
    const nodeRects: Record<string, Rect> = {};
    const seedEdges: EdgeSpec[] = [];
    if (!selfProfile) return { seedNodes, nodeRects, seedEdges };

    const spouse = members.find((m) => m.isSpouse || SPOUSE_ROLES.includes(m.roleLabel.toLowerCase())) ?? null;
    const others = members.filter((m) => m !== spouse);

    const selfKey = spouse ? `couple-${selfProfile.id}-${spouse.id}` : `person-${selfProfile.id}`;
    const selfW = spouse ? COUPLE_NODE_W : PERSON_NODE_W;
    const selfH = PERSON_NODE_H;

    if (spouse) {
      nodeRects[selfKey] = { x: 0, y: 0, w: COUPLE_NODE_W, h: COUPLE_NODE_H };
      seedNodes.push({
        key: selfKey,
        x: 0,
        y: 0,
        w: COUPLE_NODE_W,
        h: COUPLE_NODE_H,
        el: (
          <CoupleNode
            selfName={selfProfile.name}
            selfAvatarUrl={selfProfile.avatarUrl}
            spouseName={spouse.name}
            spouseAvatarUrl={spouse.avatarUrl}
            householdName={householdName}
            active={activeProfileId === selfProfile.id}
            onPress={onOpenProfile}
          />
        ),
      });
    } else {
      nodeRects[selfKey] = { x: 0, y: 0, w: PERSON_NODE_W, h: selfH };
      seedNodes.push({
        key: selfKey,
        x: 0,
        y: 0,
        w: PERSON_NODE_W,
        h: selfH,
        el: (
          <PersonNode
            width={PERSON_NODE_W}
            onPress={onOpenProfile}
            data={{
              id: selfProfile.id,
              name: selfProfile.name,
              roleLabel: 'Me',
              avatarUrl: selfProfile.avatarUrl,
              active: activeProfileId === selfProfile.id,
              isSelf: true,
            }}
          />
        ),
      });
    }

    const centerX = selfW / 2;
    const selfBottom = selfH;
    const selfMidY = selfH / 2;

    // Add node to the right — web id: add-<profileId>
    const addKey = `add-${selfProfile.id}`;
    const addX = selfW + ADD_NODE_GAP;
    const addY = (selfH - ADD_NODE_H) / 2;
    nodeRects[addKey] = { x: addX, y: addY, w: ADD_NODE_W, h: ADD_NODE_H };
    seedNodes.push({
      key: addKey,
      x: addX,
      y: addY,
      w: ADD_NODE_W,
      h: ADD_NODE_H,
      el: <AddNode onPress={onAddProfile} />,
    });
    seedEdges.push({ id: `rel-${selfProfile.id}-add`, sourceKey: selfKey, targetKey: addKey, dashed: true });

    // Businesses in a row above — web id: biz-<profileId>
    businesses.forEach((biz, i) => {
      const bizKey = `biz-${biz.id}`;
      const bx = i * (BUSINESS_NODE_W + H_GAP);
      const by = -(selfH + V_GAP);
      nodeRects[bizKey] = { x: bx, y: by, w: BUSINESS_NODE_W, h: BUSINESS_NODE_H };
      seedNodes.push({
        key: bizKey,
        x: bx,
        y: by,
        w: BUSINESS_NODE_W,
        h: BUSINESS_NODE_H,
        el: (
          <BusinessNode
            name={biz.name}
            entityLabel={biz.entityLabel}
            canManage={biz.canManage}
          />
        ),
      });
      if (biz.ownershipPct !== null) {
        seedEdges.push({
          id: `owns-${selfProfile.id}-${biz.id}`,
          sourceKey: selfKey,
          targetKey: bizKey,
          label: `${Math.round(biz.ownershipPct)}%`,
        });
      }
    });

    // Other adults + pending invitations to the left — web ids: person-<id>, pending-<invId>
    let leftX = -(PERSON_NODE_W + H_GAP);
    others.forEach((member) => {
      const memberKey = `person-${member.id}`;
      nodeRects[memberKey] = { x: leftX, y: 0, w: PERSON_NODE_W, h: PERSON_NODE_H };
      seedNodes.push({
        key: memberKey,
        x: leftX,
        y: 0,
        w: PERSON_NODE_W,
        h: PERSON_NODE_H,
        el: (
          <PersonNode
            width={PERSON_NODE_W}
            data={{
              id: member.id,
              name: member.name,
              roleLabel: member.roleLabel,
              avatarUrl: member.avatarUrl,
              locked: member.locked,
            }}
            onPress={() => onOpenMember(member)}
          />
        ),
      });
      seedEdges.push({ id: `rel-${selfProfile.id}-${member.id}`, sourceKey: selfKey, targetKey: memberKey });
      leftX -= PERSON_NODE_W + H_GAP;
    });

    invitations.forEach((inv) => {
      const invKey = `pending-${inv.id}`;
      nodeRects[invKey] = { x: leftX, y: 0, w: PERSON_NODE_W, h: PERSON_NODE_H };
      seedNodes.push({
        key: invKey,
        x: leftX,
        y: 0,
        w: PERSON_NODE_W,
        h: PERSON_NODE_H,
        el: (
          <PersonNode
            width={PERSON_NODE_W}
            data={{ id: inv.id, name: inv.name, roleLabel: 'Invitation', avatarUrl: null }}
            onPress={() => onAcceptInvitation(inv)}
          />
        ),
      });
      seedEdges.push({ id: `rel-${selfProfile.id}-pending-${inv.id}`, sourceKey: selfKey, targetKey: invKey, dashed: true });
      leftX -= PERSON_NODE_W + H_GAP;
    });

    // Children below, centered — web id: child-<childId>
    if (children.length > 0) {
      const totalW = children.length * PERSON_NODE_W + (children.length - 1) * H_GAP;
      const startX = centerX - totalW / 2;
      const childY = selfBottom + V_GAP;
      children.forEach((child, i) => {
        const childKey = `child-${child.id}`;
        const cx = startX + i * (PERSON_NODE_W + H_GAP);
        nodeRects[childKey] = { x: cx, y: childY, w: PERSON_NODE_W, h: PERSON_NODE_H };
        seedNodes.push({
          key: childKey,
          x: cx,
          y: childY,
          w: PERSON_NODE_W,
          h: PERSON_NODE_H,
          el: (
            <PersonNode
              width={PERSON_NODE_W}
              data={{
                id: child.id,
                name: child.name,
                roleLabel: 'Child',
                avatarUrl: child.avatarUrl,
                stars: child.stars,
                pending: child.pending,
                active: activeChildId === child.id,
              }}
              onPress={() => onOpenChild(child)}
            />
          ),
        });
        seedEdges.push({
          id: `parent-child-${selfKey}-${child.id}`,
          sourceKey: selfKey,
          targetKey: childKey,
        });
      });
    }

    return { seedNodes, nodeRects, seedEdges };
  }, [selfProfile, householdName, members, children, invitations, businesses, activeProfileId, activeChildId, onOpenProfile, onOpenChild, onOpenMember, onAddProfile, onAcceptInvitation]);

  // ---- Load saved positions (per active profile; fallback to seed) ----
  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    const id = `${profileId}:${seedNodes.length}`;
    layoutIdRef.current = id;
    (async () => {
      try {
        const { data, error } = await supabase
          .from('family_web_node_positions')
          .select('node_id, pos_x, pos_y')
          .eq('profile_id', profileId);
        if (cancelled) return;
        if (error) throw error;
        const map: Record<string, { x: number; y: number }> = {};
        for (const row of (data ?? []) as SavedPosition[]) {
          map[row.node_id] = { x: row.pos_x, y: row.pos_y };
        }
        setPositions(map);
      } catch {
        setPositions({});
      } finally {
        if (!cancelled) setPositionsLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profileId, seedNodes.length]);

  // Reset when the active profile changes
  useEffect(() => {
    setPositionsLoaded(false);
    setPositions({});
  }, [profileId]);

  // ---- Persist one node position, debounced ----
  const persistPosition = useCallback(
    (nodeKey: string, x: number, y: number) => {
      if (!profileId) return;
      const key = nodeKey;
      if (saveTimers.current[key]) clearTimeout(saveTimers.current[key]);
      saveTimers.current[key] = setTimeout(() => {
        const pos: PlacedNode | undefined = seedNodesRef.current.find((n) => n.key === key);
        void supabase.from('family_web_node_positions').upsert(
          {
            profile_id: profileId,
            node_id: key,
            node_type: key.startsWith('biz-')
              ? 'business'
              : key.startsWith('child-')
                ? 'person'
                : key.startsWith('add-')
                  ? 'add'
                  : key.startsWith('couple-')
                    ? 'couple'
                    : 'person',
            entity_id: key.startsWith('couple-') ? profileId : key.replace(/^(person|child|biz|add|couple|pending)-/, ''),
            pos_x: x,
            pos_y: y,
          },
          { onConflict: 'profile_id,node_id' }
        );
      }, SAVE_DEBOUNCE_MS);
    },
    [profileId]
  );

  const seedNodesRef = useRef<PlacedNode[]>(seedNodes);
  seedNodesRef.current = seedNodes;

  // ---- Drag handling (long-press to drag; scroll still works) ----
  const dragState = useRef<{ key: string; startX: number; startY: number; baseX: number; baseY: number } | null>(null);

  const handleDragStart = (key: string) => {
    const node = seedNodesRef.current.find((n) => n.key === key);
    const cur = positions[key] ?? { x: node?.x ?? 0, y: node?.y ?? 0 };
    dragState.current = { key, startX: cur.x, startY: cur.y, baseX: cur.x, baseY: cur.y };
    setDraggingKey(key);
  };

  const handleDragMove = (dx: number, dy: number) => {
    const st = dragState.current;
    if (!st) return;
    const next = {
      x: snap(st.baseX + dx),
      y: snap(st.baseY + dy),
    };
    setPositions((prev) => ({ ...prev, [st.key]: next }));
  };

  const handleDragEnd = () => {
    const st = dragState.current;
    dragState.current = null;
    setDraggingKey(null);
    if (!st) return;
    const final = positions[st.key];
    if (final) persistPosition(st.key, final.x, final.y);
  };

  // ---- Compute final node positions ----
  const placedNodes = useMemo(() => {
    if (!positionsLoaded) return [];
    return seedNodes.map((n) => {
      const saved = positions[n.key];
      if (saved) return { ...n, x: saved.x, y: saved.y };
      return n;
    });
  }, [seedNodes, positions, positionsLoaded]);

  const rectByKey = useMemo(() => {
    const map: Record<string, Rect> = {};
    for (const n of placedNodes) map[n.key] = { x: n.x, y: n.y, w: n.w, h: n.h };
    return map;
  }, [placedNodes]);

  // ---- Routed edges ----
  const routedEdges = useMemo(() => {
    if (!positionsLoaded) return [];
    const out: { id: string; d: string; label?: string; dashed?: boolean; x: number; y: number }[] = [];
    for (const e of seedEdges) {
      const src = rectByKey[e.sourceKey];
      const dst = rectByKey[e.targetKey];
      if (!src || !dst) continue;
      const sides = chooseSides(src, dst);
      const { d, mid } = routeEdge(src, dst, sides.source, sides.target);
      out.push({ id: e.id, d, label: e.label, dashed: e.dashed, x: mid.x, y: mid.y });
    }
    return out;
  }, [seedEdges, rectByKey, positionsLoaded]);

  // ---- Bounds + centering ----
  const canvas = useMemo(() => {
    if (placedNodes.length === 0) return null;
    const allX = placedNodes.flatMap((n) => [n.x, n.x + n.w]);
    const allY = placedNodes.flatMap((n) => [n.y, n.y + n.h]);
    const minX = Math.min(...allX) - CANVAS_PAD;
    const minY = Math.min(...allY) - CANVAS_PAD;
    const maxX = Math.max(...allX) + CANVAS_PAD;
    const maxY = Math.max(...allY) + CANVAS_PAD;
    return { offsetX: -minX, offsetY: -minY, width: maxX - minX, height: maxY - minY };
  }, [placedNodes]);

  useEffect(() => {
    if (canvas && contentSize.w > 0 && scrollRef.current) {
      scrollRef.current.scrollTo({
        x: Math.max(0, (canvas.width - contentSize.w) / 2),
        y: Math.max(0, (canvas.height - contentSize.h) / 2),
        animated: false,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvas?.width, canvas?.height, contentSize.w, contentSize.h]);

  const nodeHandlers = useCallback(
    (key: string, el: ReactNode): ReactNode => {
      if (key.startsWith('add-') || key.startsWith('pending-')) return el;
      return (
        <DraggableWrapper
          onDragStart={() => handleDragStart(key)}
          onDragMove={handleDragMove}
          onDragEnd={handleDragEnd}
          disabled={draggingKey !== null && draggingKey !== key}
        >
          {el}
        </DraggableWrapper>
      );
    },
    [draggingKey, positions, handleDragStart, handleDragMove, handleDragEnd]
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#0ea5e9" />
      </View>
    );
  }

  if (!selfProfile || !canvas) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyTitle}>No profile yet</Text>
        <Text style={styles.emptyText}>Create your first profile to start your family canvas.</Text>
        <TouchableOpacity style={styles.emptyBtn} onPress={onAddProfile}>
          <Text style={styles.emptyBtnText}>Create Profile</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.scroll}
      contentContainerStyle={{ width: canvas.width, height: canvas.height }}
      onLayout={(e) => setContentSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      scrollEventThrottle={16}
      canCancelContentTouches={draggingKey === null}
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
    >
      <View style={{ flex: 1 }}>
        <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
          {routedEdges.map((e) => (
            <Path
              key={e.id}
              d={e.d}
              stroke={e.dashed ? '#cbd5e1' : '#bae6fd'}
              strokeWidth={2}
              strokeDasharray={e.dashed ? '5,4' : undefined}
              fill="none"
            />
          ))}
        </Svg>
        {routedEdges
          .filter((e) => e.label)
          .map((e) => (
            <View
              key={`lbl-${e.id}`}
              pointerEvents="none"
              style={[
                styles.edgeLabel,
                { left: e.x + canvas.offsetX - 18, top: e.y + canvas.offsetY - 10 },
              ]}
            >
              <Text style={styles.edgeLabelText}>{e.label}</Text>
            </View>
          ))}
        {placedNodes.map((n) => (
          <View
            key={n.key}
            style={{
              position: 'absolute',
              left: n.x + canvas.offsetX,
              top: n.y + canvas.offsetY,
              width: n.w,
              height: n.h,
              zIndex: draggingKey === n.key ? 10 : 1,
            }}
          >
            {nodeHandlers(n.key, n.el)}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

// Long-press drag wrapper (gesture-handler PanButton pattern kept simple)
import { PanGestureHandler, State, type PanGestureHandlerGestureEvent } from 'react-native-gesture-handler';
import Animated, { useSharedValue } from 'react-native-reanimated';

function DraggableWrapper({
  children,
  onDragStart,
  onDragMove,
  onDragEnd,
  disabled,
}: {
  children: ReactNode;
  onDragStart: () => void;
  onDragMove: (dx: number, dy: number) => void;
  onDragEnd: () => void;
  disabled: boolean;
}) {
  const active = useSharedValue(false);
  const onGestureEvent = (e: PanGestureHandlerGestureEvent) => {
    if (disabled) return;
    onDragMove(e.nativeEvent.translationX, e.nativeEvent.translationY);
  };
  const onHandlerStateChange = (e: PanGestureHandlerGestureEvent) => {
    if (e.nativeEvent.state === State.BEGAN) {
      active.value = true;
      onDragStart();
    } else if (e.nativeEvent.state === State.END || e.nativeEvent.state === State.CANCELLED) {
      active.value = false;
      onDragEnd();
    }
  };
  return (
    <PanGestureHandler
      onGestureEvent={onGestureEvent}
      onHandlerStateChange={onHandlerStateChange}
      minDist={8}
      enabled={!disabled}
    >
      <View style={{ flex: 1 }}>{children}</View>
    </PanGestureHandler>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: '#f1f5f9' },
  center: { flex: 1, backgroundColor: '#f1f5f9', justifyContent: 'center', alignItems: 'center', gap: 8, padding: 32 },
  emptyTitle: { fontFamily: 'Nunito-Bold', fontSize: 20, color: '#0f172a' },
  emptyText: { fontFamily: 'Inter-Regular', fontSize: 14, color: '#64748b', textAlign: 'center', lineHeight: 21 },
  emptyBtn: {
    marginTop: 12,
    backgroundColor: '#0ea5e9',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 14,
  },
  emptyBtnText: { fontFamily: 'Inter-SemiBold', fontSize: 15, color: '#ffffff' },
  edgeLabel: {
    position: 'absolute',
    backgroundColor: '#ffffff',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: '#fed7aa',
  },
  edgeLabelText: { fontFamily: 'Inter-SemiBold', fontSize: 10, color: '#ea580c' },
});
