import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import type { ReactNode } from 'react';
import Svg, { Path } from 'react-native-svg';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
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
import { chooseSides, routeEdge, type Rect } from './autoRoute';

const H_GAP = 32;
const V_GAP = 100;
const ADD_NODE_GAP = 40;
const CANVAS_PAD = 240;
const SNAP_GRID = 20;
const SAVE_DEBOUNCE_MS = 800;
const MIN_SCALE = 0.65;
const MAX_SCALE = 2.5;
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

interface SavedPosition {
  node_id: string;
  pos_x: number;
  pos_y: number;
}

interface Point {
  x: number;
  y: number;
}

function snap(value: number): number {
  return Math.round(value / SNAP_GRID) * SNAP_GRID;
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
  const profileId = selfProfile?.id;
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [positions, setPositions] = useState<Record<string, Point>>({});
  const [positionsLoaded, setPositionsLoaded] = useState(false);
  const positionsRef = useRef<Record<string, Point>>({});
  const saveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const centeredProfileRef = useRef<string | null>(null);
  const dragFinalRef = useRef<Point | null>(null);

  const panX = useSharedValue(0);
  const panY = useSharedValue(0);
  const scale = useSharedValue(1);
  const panStartX = useSharedValue(0);
  const panStartY = useSharedValue(0);
  const pinchStartScale = useSharedValue(1);
  const pinchStartX = useSharedValue(0);
  const pinchStartY = useSharedValue(0);
  const pinchFocalX = useSharedValue(0);
  const pinchFocalY = useSharedValue(0);
  const pinching = useSharedValue(false);
  const gestureMode = useSharedValue(0);
  const activeNodeKey = useSharedValue('');
  const dragBaseX = useSharedValue(0);
  const dragBaseY = useSharedValue(0);

  const { seedNodes, seedEdges } = useMemo(() => {
    const seedNodes: PlacedNode[] = [];
    const nodeRects: Record<string, Rect> = {};
    const seedEdges: EdgeSpec[] = [];
    if (!selfProfile) return { seedNodes, seedEdges };

    const spouse = members.find((member) => member.isSpouse || SPOUSE_ROLES.includes(member.roleLabel.toLowerCase())) ?? null;
    const others = members.filter((member) => member !== spouse);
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
    const addKey = `add-${selfProfile.id}`;
    const addX = selfW + ADD_NODE_GAP;
    const addY = (selfH - ADD_NODE_H) / 2;
    nodeRects[addKey] = { x: addX, y: addY, w: ADD_NODE_W, h: ADD_NODE_H };
    seedNodes.push({ key: addKey, x: addX, y: addY, w: ADD_NODE_W, h: ADD_NODE_H, el: <AddNode onPress={onAddProfile} /> });
    seedEdges.push({ id: `rel-${selfProfile.id}-add`, sourceKey: selfKey, targetKey: addKey, dashed: true });

    businesses.forEach((business, index) => {
      const key = `biz-${business.id}`;
      const x = index * (BUSINESS_NODE_W + H_GAP);
      const y = -(selfH + V_GAP);
      nodeRects[key] = { x, y, w: BUSINESS_NODE_W, h: BUSINESS_NODE_H };
      seedNodes.push({
        key,
        x,
        y,
        w: BUSINESS_NODE_W,
        h: BUSINESS_NODE_H,
        el: <BusinessNode name={business.name} entityLabel={business.entityLabel} canManage={business.canManage} />,
      });
      if (business.ownershipPct !== null) {
        seedEdges.push({
          id: `owns-${selfProfile.id}-${business.id}`,
          sourceKey: selfKey,
          targetKey: key,
          label: `${Math.round(business.ownershipPct)}%`,
        });
      }
    });

    let leftX = -(PERSON_NODE_W + H_GAP);
    others.forEach((member) => {
      const key = `person-${member.id}`;
      nodeRects[key] = { x: leftX, y: 0, w: PERSON_NODE_W, h: PERSON_NODE_H };
      seedNodes.push({
        key,
        x: leftX,
        y: 0,
        w: PERSON_NODE_W,
        h: PERSON_NODE_H,
        el: (
          <PersonNode
            width={PERSON_NODE_W}
            data={{ id: member.id, name: member.name, roleLabel: member.roleLabel, avatarUrl: member.avatarUrl, locked: member.locked }}
            onPress={() => onOpenMember(member)}
          />
        ),
      });
      seedEdges.push({ id: `rel-${selfProfile.id}-${member.id}`, sourceKey: selfKey, targetKey: key });
      leftX -= PERSON_NODE_W + H_GAP;
    });

    invitations.forEach((invitation) => {
      const key = `pending-${invitation.id}`;
      nodeRects[key] = { x: leftX, y: 0, w: PERSON_NODE_W, h: PERSON_NODE_H };
      seedNodes.push({
        key,
        x: leftX,
        y: 0,
        w: PERSON_NODE_W,
        h: PERSON_NODE_H,
        el: (
          <PersonNode
            width={PERSON_NODE_W}
            data={{ id: invitation.id, name: invitation.name, roleLabel: 'Invitation', avatarUrl: null }}
            onPress={() => onAcceptInvitation(invitation)}
          />
        ),
      });
      seedEdges.push({ id: `rel-${selfProfile.id}-pending-${invitation.id}`, sourceKey: selfKey, targetKey: key, dashed: true });
      leftX -= PERSON_NODE_W + H_GAP;
    });

    if (children.length > 0) {
      const totalW = children.length * PERSON_NODE_W + (children.length - 1) * H_GAP;
      const startX = centerX - totalW / 2;
      const childY = selfBottom + V_GAP;
      children.forEach((child, index) => {
        const key = `child-${child.id}`;
        const x = startX + index * (PERSON_NODE_W + H_GAP);
        nodeRects[key] = { x, y: childY, w: PERSON_NODE_W, h: PERSON_NODE_H };
        seedNodes.push({
          key,
          x,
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
        seedEdges.push({ id: `parent-child-${selfKey}-${child.id}`, sourceKey: selfKey, targetKey: key });
      });
    }

    return { seedNodes, seedEdges };
  }, [selfProfile, householdName, members, children, invitations, businesses, activeProfileId, activeChildId, onOpenProfile, onOpenChild, onOpenMember, onAddProfile, onAcceptInvitation]);

  useEffect(() => {
    positionsRef.current = positions;
  }, [positions]);

  useEffect(() => {
    if (!profileId) {
      setPositionsLoaded(false);
      setPositions({});
      return;
    }
    let cancelled = false;
    setPositionsLoaded(false);
    setPositions({});
    (async () => {
      try {
        const { data, error } = await supabase
          .from('family_web_node_positions')
          .select('node_id, pos_x, pos_y')
          .eq('profile_id', profileId);
        if (cancelled) return;
        if (error) throw error;
        const loaded: Record<string, Point> = {};
        for (const row of (data ?? []) as SavedPosition[]) {
          loaded[row.node_id] = { x: row.pos_x, y: row.pos_y };
        }
        setPositions(loaded);
      } catch {
        if (!cancelled) setPositions({});
      } finally {
        if (!cancelled) setPositionsLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  useEffect(() => {
    return () => {
      Object.values(saveTimers.current).forEach((timer) => clearTimeout(timer));
    };
  }, []);

  const seedNodesRef = useRef<PlacedNode[]>(seedNodes);
  seedNodesRef.current = seedNodes;

  const persistPosition = useCallback((nodeKey: string, point: Point) => {
    if (!profileId) return;
    const previousTimer = saveTimers.current[nodeKey];
    if (previousTimer) clearTimeout(previousTimer);
    saveTimers.current[nodeKey] = setTimeout(() => {
      void supabase.from('family_web_node_positions').upsert(
        {
          profile_id: profileId,
          node_id: nodeKey,
          node_type: nodeKey.startsWith('biz-')
            ? 'business'
            : nodeKey.startsWith('child-')
              ? 'person'
              : nodeKey.startsWith('add-')
                ? 'add'
                : nodeKey.startsWith('couple-')
                  ? 'couple'
                  : 'person',
          entity_id: nodeKey.startsWith('couple-') ? profileId : nodeKey.replace(/^(person|child|biz|add|couple|pending)-/, ''),
          pos_x: point.x,
          pos_y: point.y,
        },
        { onConflict: 'profile_id,node_id' }
      );
    }, SAVE_DEBOUNCE_MS);
  }, [profileId]);

  const placedNodes = useMemo(() => {
    if (!positionsLoaded) return [];
    return seedNodes.map((node) => ({ ...node, ...(positions[node.key] ?? {}) }));
  }, [seedNodes, positions, positionsLoaded]);

  const canvas = useMemo(() => {
    if (placedNodes.length === 0) return null;
    const allX = placedNodes.flatMap((node) => [node.x, node.x + node.w]);
    const allY = placedNodes.flatMap((node) => [node.y, node.y + node.h]);
    const minX = Math.min(...allX) - CANVAS_PAD;
    const minY = Math.min(...allY) - CANVAS_PAD;
    const maxX = Math.max(...allX) + CANVAS_PAD;
    const maxY = Math.max(...allY) + CANVAS_PAD;
    return { offsetX: -minX, offsetY: -minY, width: maxX - minX, height: maxY - minY };
  }, [placedNodes]);

  const rectByKey = useMemo(() => {
    const map: Record<string, Rect> = {};
    if (!canvas) return map;
    for (const node of placedNodes) {
      map[node.key] = { x: node.x + canvas.offsetX, y: node.y + canvas.offsetY, w: node.w, h: node.h };
    }
    return map;
  }, [canvas, placedNodes]);

  const routedEdges = useMemo(() => {
    if (!canvas) return [];
    const routed: { id: string; d: string; label?: string; dashed?: boolean; x: number; y: number }[] = [];
    for (const edge of seedEdges) {
      const source = rectByKey[edge.sourceKey];
      const target = rectByKey[edge.targetKey];
      if (!source || !target) continue;
      const sides = chooseSides(source, target);
      const { d, mid } = routeEdge(source, target, sides.source, sides.target);
      routed.push({ id: edge.id, d, label: edge.label, dashed: edge.dashed, x: mid.x, y: mid.y });
    }
    return routed;
  }, [canvas, rectByKey, seedEdges]);

  const interactiveRects = useMemo(() => rectByKey, [rectByKey]);
  const draggableKeys = useMemo(() => {
    const keys: Record<string, boolean> = {};
    for (const node of placedNodes) keys[node.key] = !node.key.startsWith('add-') && !node.key.startsWith('pending-');
    return keys;
  }, [placedNodes]);

  useEffect(() => {
    if (!canvas || !profileId || !positionsLoaded || viewport.width === 0 || viewport.height === 0) return;
    if (centeredProfileRef.current === profileId) return;
    panX.value = (viewport.width - canvas.width) / 2;
    panY.value = (viewport.height - canvas.height) / 2;
    scale.value = 1;
    centeredProfileRef.current = profileId;
  }, [canvas, profileId, positionsLoaded, viewport.height, viewport.width, panX, panY, scale]);

  useEffect(() => {
    if (profileId !== centeredProfileRef.current) {
      centeredProfileRef.current = null;
    }
  }, [profileId]);

  const updateDraggedNode = useCallback((key: string, point: Point) => {
    dragFinalRef.current = point;
    setPositions((previous) => ({ ...previous, [key]: point }));
  }, []);

  const finishDraggedNode = useCallback((key: string) => {
    const point = dragFinalRef.current;
    dragFinalRef.current = null;
    if (point) persistPosition(key, point);
  }, [persistPosition]);

  const canvasGesture = useMemo(() => {
    const panGesture = Gesture.Pan()
      .minDistance(5)
      .onStart((event) => {
        panStartX.value = panX.value;
        panStartY.value = panY.value;
        const sceneX = (event.x - panX.value) / scale.value;
        const sceneY = (event.y - panY.value) / scale.value;
        let hitKey = '';
        for (const key of Object.keys(interactiveRects)) {
          const rect = interactiveRects[key];
          if (sceneX >= rect.x && sceneX <= rect.x + rect.w && sceneY >= rect.y && sceneY <= rect.y + rect.h) {
            hitKey = key;
            break;
          }
        }
        if (hitKey && draggableKeys[hitKey]) {
          gestureMode.value = 2;
          activeNodeKey.value = hitKey;
          const node = rectByKey[hitKey];
          dragBaseX.value = node.x - (canvas?.offsetX ?? 0);
          dragBaseY.value = node.y - (canvas?.offsetY ?? 0);
        } else if (hitKey) {
          gestureMode.value = 0;
        } else {
          gestureMode.value = 1;
        }
      })
      .onUpdate((event) => {
        if (pinching.value) return;
        if (gestureMode.value === 1) {
          panX.value = panStartX.value + event.translationX;
          panY.value = panStartY.value + event.translationY;
        } else if (gestureMode.value === 2) {
          const key = activeNodeKey.value;
          const next = {
            x: snap(dragBaseX.value + event.translationX / scale.value),
            y: snap(dragBaseY.value + event.translationY / scale.value),
          };
          runOnJS(updateDraggedNode)(key, next);
        }
      })
      .onFinalize(() => {
        if (gestureMode.value === 2) {
          runOnJS(finishDraggedNode)(activeNodeKey.value);
        }
        gestureMode.value = 0;
        activeNodeKey.value = '';
      });

    const pinchGesture = Gesture.Pinch()
      .onStart((event) => {
        pinching.value = true;
        pinchStartScale.value = scale.value;
        pinchStartX.value = panX.value;
        pinchStartY.value = panY.value;
        pinchFocalX.value = event.focalX;
        pinchFocalY.value = event.focalY;
      })
      .onUpdate((event) => {
        const nextScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, pinchStartScale.value * event.scale));
        const worldX = (pinchFocalX.value - pinchStartX.value) / pinchStartScale.value;
        const worldY = (pinchFocalY.value - pinchStartY.value) / pinchStartScale.value;
        scale.value = nextScale;
        panX.value = pinchFocalX.value - worldX * nextScale;
        panY.value = pinchFocalY.value - worldY * nextScale;
      })
      .onFinalize(() => {
        pinching.value = false;
      });

    return Gesture.Simultaneous(panGesture, pinchGesture);
  }, [canvas, draggableKeys, finishDraggedNode, interactiveRects, rectByKey, updateDraggedNode, activeNodeKey, canvas, dragBaseX, dragBaseY, gestureMode, panStartX, panStartY, panX, panY, pinching, pinchFocalX, pinchFocalY, pinchStartScale, pinchStartX, pinchStartY, scale]);

  const animatedMapStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: panX.value }, { translateY: panY.value }, { scale: scale.value }],
  }));

  const zoomBy = (factor: number) => {
    scale.value = withTiming(Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale.value * factor)));
  };

  const centerCanvas = () => {
    if (!canvas) return;
    scale.value = withTiming(1);
    panX.value = withTiming((viewport.width - canvas.width) / 2);
    panY.value = withTiming((viewport.height - canvas.height) / 2);
  };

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
    <View
      style={styles.viewport}
      onLayout={(event) => setViewport({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}
    >
      <GestureDetector gesture={canvasGesture}>
        <Animated.View style={[styles.map, { width: canvas.width, height: canvas.height }, animatedMapStyle]}>
          <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
            {routedEdges.map((edge) => (
              <Path
                key={edge.id}
                d={edge.d}
                stroke={edge.dashed ? '#cbd5e1' : '#bae6fd'}
                strokeWidth={2}
                strokeDasharray={edge.dashed ? '5,4' : undefined}
                fill="none"
              />
            ))}
          </Svg>
          {routedEdges.filter((edge) => edge.label).map((edge) => (
            <View
              key={`lbl-${edge.id}`}
              pointerEvents="none"
              style={[styles.edgeLabel, { left: edge.x - 18, top: edge.y - 10 }]}
            >
              <Text style={styles.edgeLabelText}>{edge.label}</Text>
            </View>
          ))}
          {placedNodes.map((node) => (
            <View
              key={node.key}
              style={{
                position: 'absolute',
                left: node.x + canvas.offsetX,
                top: node.y + canvas.offsetY,
                width: node.w,
                height: node.h,
                zIndex: 2,
              }}
            >
              {node.el}
            </View>
          ))}
        </Animated.View>
      </GestureDetector>

      <View style={styles.canvasHint} pointerEvents="none">
        <Text style={styles.canvasHintText}>Drag the map to explore</Text>
      </View>
      <View style={styles.zoomControls}>
        <TouchableOpacity style={styles.zoomButton} onPress={() => zoomBy(0.85)} accessibilityLabel="Zoom out">
          <Text style={styles.zoomButtonText}>−</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.zoomButton} onPress={centerCanvas} accessibilityLabel="Center canvas">
          <Text style={styles.zoomValue}>{Math.round(scale.value * 100)}%</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.zoomButton} onPress={() => zoomBy(1.18)} accessibilityLabel="Zoom in">
          <Text style={styles.zoomButtonText}>+</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  viewport: { flex: 1, overflow: 'hidden', backgroundColor: '#f1f5f9' },
  map: { position: 'absolute', left: 0, top: 0 },
  center: { flex: 1, backgroundColor: '#f1f5f9', justifyContent: 'center', alignItems: 'center', gap: 8, padding: 32 },
  emptyTitle: { fontFamily: 'Nunito-Bold', fontSize: 20, color: '#0f172a' },
  emptyText: { fontFamily: 'Inter-Regular', fontSize: 14, color: '#64748b', textAlign: 'center', lineHeight: 21 },
  emptyBtn: { marginTop: 12, backgroundColor: '#0ea5e9', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 14 },
  emptyBtnText: { fontFamily: 'Inter-SemiBold', fontSize: 15, color: '#ffffff' },
  edgeLabel: { position: 'absolute', backgroundColor: '#ffffff', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2, borderWidth: 1, borderColor: '#fed7aa' },
  edgeLabelText: { fontFamily: 'Inter-SemiBold', fontSize: 10, color: '#ea580c' },
  canvasHint: { position: 'absolute', top: 14, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.86)' },
  canvasHintText: { fontFamily: 'Inter-Medium', fontSize: 11, color: '#64748b' },
  zoomControls: { position: 'absolute', right: 16, bottom: 16, flexDirection: 'row', alignItems: 'center', gap: 4, padding: 4, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.94)', borderWidth: 1, borderColor: '#e2e8f0', shadowColor: '#0f172a', shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  zoomButton: { minWidth: 34, height: 32, paddingHorizontal: 6, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  zoomButtonText: { fontFamily: 'Inter-SemiBold', fontSize: 22, color: '#334155', lineHeight: 24 },
  zoomValue: { fontFamily: 'Inter-SemiBold', fontSize: 11, color: '#64748b' },
});
