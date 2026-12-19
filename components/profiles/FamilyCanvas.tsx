import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import type { ReactNode } from 'react';
import Svg, { Path } from 'react-native-svg';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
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
import { COLORS } from '@/lib/theme';

const H_GAP = 32;
const V_GAP = 88;
const ADD_NODE_GAP = 40;
const CANVAS_PAD = 120;
const MIN_SCALE = 0.25;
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

interface Point {
  x: number;
  y: number;
}

interface LineSpec {
  id: string;
  d: string;
  dashed?: boolean;
  label?: string;
  labelX?: number;
  labelY?: number;
}

function linePath(points: Point[]): string {
  if (points.length < 2) return '';
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
}

function branchPath(segments: Point[][]): string {
  return segments.map(linePath).filter(Boolean).join(' ');
}

function isProfileNode(key: string): boolean {
  return key.startsWith('person-') || key.startsWith('child-') || key.startsWith('biz-') || key.startsWith('couple-');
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
  const previousKeysRef = useRef<string[]>([]);
  const previousProfileRef = useRef<string | undefined>(undefined);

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

  const { seedNodes, seedEdges } = useMemo(() => {
    const seedNodes: PlacedNode[] = [];
    const seedEdges: EdgeSpec[] = [];
    if (!selfProfile) return { seedNodes, seedEdges };

    const spouse = members.find((member) => member.isSpouse || SPOUSE_ROLES.includes(member.roleLabel.toLowerCase())) ?? null;
    const others = members.filter((member) => member !== spouse);
    const selfKey = spouse ? `couple-${selfProfile.id}-${spouse.id}` : `person-${selfProfile.id}`;
    const selfW = spouse ? COUPLE_NODE_W : PERSON_NODE_W;
    const selfH = spouse ? COUPLE_NODE_H : PERSON_NODE_H;

    if (spouse) {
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
      seedNodes.push({
        key: selfKey,
        x: 0,
        y: 0,
        w: PERSON_NODE_W,
        h: PERSON_NODE_H,
        el: (
          <PersonNode
            width={PERSON_NODE_W}
            height={PERSON_NODE_H}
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
    const addKey = `add-${selfProfile.id}`;
    const addX = selfW + ADD_NODE_GAP;
    const addY = (selfH - ADD_NODE_H) / 2;
    seedNodes.push({ key: addKey, x: addX, y: addY, w: ADD_NODE_W, h: ADD_NODE_H, el: <AddNode onPress={onAddProfile} /> });
    seedEdges.push({ id: `rel-${selfProfile.id}-add`, sourceKey: selfKey, targetKey: addKey, dashed: true });

    const businessY = -(BUSINESS_NODE_H + V_GAP);
    businesses.forEach((business, index) => {
      const key = `biz-${business.id}`;
      const x = index * (BUSINESS_NODE_W + H_GAP);
      seedNodes.push({
        key,
        x,
        y: businessY,
        w: BUSINESS_NODE_W,
        h: BUSINESS_NODE_H,
        el: <BusinessNode name={business.name} entityLabel={business.entityLabel} canManage={business.canManage} />,
      });
    });

    const adultGap = 24;
    const adultTotalHeight = others.length * PERSON_NODE_H + Math.max(0, others.length - 1) * adultGap;
    const adultX = -(PERSON_NODE_W + H_GAP);
    let adultY = (selfH - adultTotalHeight) / 2;
    others.forEach((member) => {
      const key = `person-${member.id}`;
      seedNodes.push({
        key,
        x: adultX,
        y: adultY,
        w: PERSON_NODE_W,
        h: PERSON_NODE_H,
        el: (
          <PersonNode
            width={PERSON_NODE_W}
            height={PERSON_NODE_H}
            data={{ id: member.id, name: member.name, roleLabel: member.roleLabel, avatarUrl: member.avatarUrl, locked: member.locked }}
            onPress={() => onOpenMember(member)}
          />
        ),
      });
      adultY += PERSON_NODE_H + adultGap;
    });

    invitations.forEach((invitation, index) => {
      const key = `pending-${invitation.id}`;
      const y = adultY + index * (PERSON_NODE_H + adultGap);
      seedNodes.push({
        key,
        x: adultX,
        y,
        w: PERSON_NODE_W,
        h: PERSON_NODE_H,
        el: (
          <PersonNode
            width={PERSON_NODE_W}
            height={PERSON_NODE_H}
            data={{ id: invitation.id, name: invitation.name, roleLabel: invitation.roleLabel || 'Invitation', avatarUrl: null }}
            onPress={() => onAcceptInvitation(invitation)}
          />
        ),
      });
    });

    const childGap = 32;
    const childTotalWidth = children.length * PERSON_NODE_W + Math.max(0, children.length - 1) * childGap;
    const childStartX = centerX - childTotalWidth / 2;
    const childY = selfH + V_GAP;
    children.forEach((child, index) => {
      const key = `child-${child.id}`;
      const x = childStartX + index * (PERSON_NODE_W + childGap);
      seedNodes.push({
        key,
        x,
        y: childY,
        w: PERSON_NODE_W,
        h: PERSON_NODE_H,
        el: (
          <PersonNode
            width={PERSON_NODE_W}
            height={PERSON_NODE_H}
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
    });

    return { seedNodes, seedEdges };
  }, [selfProfile, householdName, members, children, invitations, businesses, activeProfileId, activeChildId, onOpenProfile, onOpenChild, onOpenMember, onAddProfile, onAcceptInvitation]);

  const placedNodes = seedNodes;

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

  const directEdges = useMemo(() => {
    const routed: LineSpec[] = [];
    for (const edge of seedEdges) {
      const source = rectByKey[edge.sourceKey];
      const target = rectByKey[edge.targetKey];
      if (!source || !target) continue;
      const sides = chooseSides(source, target);
      const { d, mid } = routeEdge(source, target, sides.source, sides.target);
      routed.push({ id: edge.id, d, dashed: edge.dashed, label: edge.label, labelX: mid.x, labelY: mid.y });
    }
    return routed;
  }, [rectByKey, seedEdges]);

  const branchLines = useMemo(() => {
    if (!canvas || !selfProfile) return [];
    const rootKey = placedNodes.find((node) => node.key.startsWith('couple-'))?.key
      ?? placedNodes.find((node) => node.key === `person-${selfProfile.id}`)?.key;
    if (!rootKey) return [];
    const root = rectByKey[rootKey];
    if (!root) return [];

    const lines: LineSpec[] = [];
    const childNodes = placedNodes.filter((node) => node.key.startsWith('child-'));
    if (childNodes.length > 0) {
      const childrenRects = childNodes.map((node) => rectByKey[node.key]).filter(Boolean);
      const railY = root.y + root.h + V_GAP / 2;
      const rootPoint = { x: root.x + root.w / 2, y: root.y + root.h };
      const childCenters = childrenRects.map((rect) => rect.x + rect.w / 2);
      lines.push({
        id: 'branch-children-main',
        d: branchPath([
          [rootPoint, { x: rootPoint.x, y: railY }],
          [{ x: Math.min(...childCenters), y: railY }, { x: Math.max(...childCenters), y: railY }],
        ]),
      });
      childrenRects.forEach((rect, index) => {
        const x = rect.x + rect.w / 2;
        lines.push({ id: `branch-child-${index}`, d: linePath([{ x, y: railY }, { x, y: rect.y }]) });
      });
    }

    const adultNodes = placedNodes.filter((node) => (node.key.startsWith('person-') && node.key !== rootKey) || node.key.startsWith('pending-'));
    if (adultNodes.length > 0) {
      const adultRects = adultNodes.map((node) => ({ key: node.key, rect: rectByKey[node.key] })).filter((item) => item.rect);
      const railX = root.x - 24;
      const centers = adultRects.map((item) => item.rect.y + item.rect.h / 2);
      const rootPoint = { x: root.x, y: root.y + root.h / 2 };
      lines.push({
        id: 'branch-adults-main',
        d: branchPath([
          [rootPoint, { x: railX, y: rootPoint.y }],
          [{ x: railX, y: Math.min(...centers) }, { x: railX, y: Math.max(...centers) }],
        ]),
      });
      adultRects.forEach(({ key, rect }) => {
        const y = rect.y + rect.h / 2;
        lines.push({
          id: `branch-adult-${key}`,
          d: linePath([{ x: rect.x + rect.w, y }, { x: railX, y }]),
          dashed: key.startsWith('pending-'),
        });
      });
    }

    const businessNodes = placedNodes.filter((node) => node.key.startsWith('biz-'));
    if (businessNodes.length > 0) {
      const businessRects = businessNodes.map((node) => rectByKey[node.key]).filter(Boolean);
      const railY = root.y - 24;
      const rootPoint = { x: root.x + root.w / 2, y: root.y };
      const centers = businessRects.map((rect) => rect.x + rect.w / 2);
      lines.push({
        id: 'branch-business-main',
        d: branchPath([
          [rootPoint, { x: rootPoint.x, y: railY }],
          [{ x: Math.min(...centers), y: railY }, { x: Math.max(...centers), y: railY }],
        ]),
      });
      businessRects.forEach((rect, index) => {
        const x = rect.x + rect.w / 2;
        const business = businesses[index];
        lines.push({
          id: `branch-business-${index}`,
          d: linePath([{ x, y: railY }, { x, y: rect.y + rect.h }]),
          label: business?.ownershipPct === null || business?.ownershipPct === undefined ? undefined : `${Math.round(business.ownershipPct)}%`,
          labelX: x,
          labelY: (railY + rect.y + rect.h) / 2,
        });
      });
    }

    return lines;
  }, [businesses, canvas, members, placedNodes, rectByKey, selfProfile]);

  const nodeKeys = useMemo(() => placedNodes.map((node) => node.key), [placedNodes]);

  const fitToCanvas = useCallback(() => {
    if (!canvas || viewport.width === 0 || viewport.height === 0) return;
    const availableWidth = Math.max(1, viewport.width - 28);
    const availableHeight = Math.max(1, viewport.height - 28);
    const nextScale = Math.min(1, Math.max(MIN_SCALE, Math.min(availableWidth / canvas.width, availableHeight / canvas.height)));
    scale.value = nextScale;
    panX.value = (viewport.width - canvas.width * nextScale) / 2;
    panY.value = (viewport.height - canvas.height * nextScale) / 2;
  }, [canvas, panX, panY, scale, viewport.height, viewport.width]);

  useEffect(() => {
    if (!canvas || !profileId || viewport.width === 0 || viewport.height === 0) return;
    const profileChanged = previousProfileRef.current !== profileId;
    const newProfileAdded = nodeKeys.some((key) => !previousKeysRef.current.includes(key) && isProfileNode(key));
    if (profileChanged || previousKeysRef.current.length === 0 || newProfileAdded) fitToCanvas();
    previousKeysRef.current = nodeKeys;
    previousProfileRef.current = profileId;
  }, [canvas, fitToCanvas, nodeKeys, profileId, viewport.height, viewport.width]);

  const canvasGesture = useMemo(() => {
    const panGesture = Gesture.Pan()
      .minDistance(2)
      .onStart(() => {
        panStartX.value = panX.value;
        panStartY.value = panY.value;
      })
      .onUpdate((event) => {
        if (!pinching.value) {
          panX.value = panStartX.value + event.translationX;
          panY.value = panStartY.value + event.translationY;
        }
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
  }, [panStartX, panStartY, panX, panY, pinchFocalX, pinchFocalY, pinchStartScale, pinchStartX, pinchStartY, pinching, scale]);

  const animatedMapStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: panX.value }, { translateY: panY.value }, { scale: scale.value }],
    transformOrigin: '0 0',
  }));

  const zoomBy = (factor: number) => {
    scale.value = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale.value * factor));
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.blue} />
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

  const lines = [...directEdges, ...branchLines];

  return (
    <View
      style={styles.viewport}
      onLayout={(event) => setViewport({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}
    >
      <GestureDetector gesture={canvasGesture}>
        <Animated.View style={[styles.map, { width: canvas.width, height: canvas.height }, animatedMapStyle]}>
          <Svg width={canvas.width} height={canvas.height} style={StyleSheet.absoluteFill} pointerEvents="none">
            {lines.map((line) => (
              <Path
                key={line.id}
                d={line.d}
                stroke={line.dashed ? COLORS.lightMuted : COLORS.blue}
                strokeWidth={2.5}
                opacity={0.95}
                strokeDasharray={line.dashed ? '5,4' : undefined}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            ))}
          </Svg>
          {lines.filter((line) => line.label).map((line) => (
            <View
              key={`lbl-${line.id}`}
              pointerEvents="none"
              style={[styles.edgeLabel, { left: (line.labelX ?? 0) - 18, top: (line.labelY ?? 0) - 10 }]}
            >
              <Text style={styles.edgeLabelText}>{line.label}</Text>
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
        <TouchableOpacity style={styles.zoomButton} onPress={fitToCanvas} accessibilityLabel="Fit all profiles">
          <Text style={styles.zoomValue}>Fit</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.zoomButton} onPress={() => zoomBy(1.18)} accessibilityLabel="Zoom in">
          <Text style={styles.zoomButtonText}>+</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  viewport: { flex: 1, overflow: 'hidden', backgroundColor: COLORS.background },
  map: { position: 'absolute', left: 0, top: 0 },
  center: { flex: 1, backgroundColor: COLORS.background, justifyContent: 'center', alignItems: 'center', gap: 8, padding: 32 },
  emptyTitle: { fontFamily: 'Nunito-Bold', fontSize: 20, color: COLORS.text },
  emptyText: { fontFamily: 'Inter-Regular', fontSize: 14, color: COLORS.muted, textAlign: 'center', lineHeight: 21 },
  emptyBtn: { marginTop: 12, backgroundColor: COLORS.blue, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 14 },
  emptyBtnText: { fontFamily: 'Inter-SemiBold', fontSize: 15, color: COLORS.white },
  edgeLabel: { position: 'absolute', backgroundColor: '#ffffff', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2, borderWidth: 1, borderColor: '#fed7aa' },
  edgeLabelText: { fontFamily: 'Inter-SemiBold', fontSize: 10, color: '#ea580c' },
  canvasHint: { position: 'absolute', top: 14, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.86)' },
  canvasHintText: { fontFamily: 'Inter-Medium', fontSize: 11, color: COLORS.muted },
  zoomControls: { position: 'absolute', right: 16, bottom: 16, zIndex: 10, flexDirection: 'row', alignItems: 'center', gap: 4, padding: 4, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.94)', borderWidth: 1, borderColor: COLORS.border, shadowColor: COLORS.text, shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 6 },
  zoomButton: { minWidth: 34, height: 32, paddingHorizontal: 6, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  zoomButtonText: { fontFamily: 'Inter-SemiBold', fontSize: 22, color: COLORS.blueDark, lineHeight: 24 },
  zoomValue: { fontFamily: 'Inter-SemiBold', fontSize: 11, color: COLORS.muted },
});
