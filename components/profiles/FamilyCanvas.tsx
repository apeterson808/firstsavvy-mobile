import { useEffect, useMemo, useRef, useState } from 'react';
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
import {
  PERSON_NODE_W,
  PERSON_NODE_H,
  COUPLE_NODE_W,
  ADD_NODE_W,
  PersonNode,
  CoupleNode,
  AddNode,
  type PersonNodeData,
} from './CanvasNodes';

const H_GAP = 32;
const V_GAP = 90;
const ADD_NODE_GAP = 40;
const CANVAS_PAD = 120;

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
}

export interface CanvasInvitation {
  id: string;
  name: string;
  roleLabel: string;
}

interface Props {
  selfProfile: { id: string; name: string; avatarUrl?: string | null } | null;
  householdName: string;
  members: CanvasMember[];
  children: CanvasChild[];
  invitations: CanvasInvitation[];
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

export default function FamilyCanvas({
  selfProfile,
  householdName,
  members,
  children,
  invitations,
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

  const layout = useMemo(() => {
    if (!selfProfile) return null;
    const spouse = members.find((m) => SPOUSE_ROLES.includes(m.roleLabel.toLowerCase())) ?? null;
    const others = members.filter((m) => m !== spouse && m.roleLabel.toLowerCase() !== 'child');

    const nodes: PlacedNode[] = [];
    const edges: { x1: number; y1: number; x2: number; y2: number; dashed?: boolean }[] = [];

    const selfH = PERSON_NODE_H;
    let selfX = 0;
    let selfY = 0;
    let selfW = PERSON_NODE_W;

    if (spouse) {
      selfW = COUPLE_NODE_W;
      nodes.push({
        key: 'self-couple',
        x: 0,
        y: 0,
        w: COUPLE_NODE_W,
        h: selfH,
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
      nodes.push({
        key: 'self',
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
    const selfBottom = selfY + selfH;
    const selfMidY = selfY + selfH / 2;
    const selfAnchor = { x: centerX, y: selfMidY };

    // Add-profile node to the right
    const addX = selfW + ADD_NODE_GAP;
    const addY = (selfH - ADD_NODE_W) / 2;
    nodes.push({
      key: 'add',
      x: addX,
      y: addY,
      w: ADD_NODE_W,
      h: ADD_NODE_W,
      el: <AddNode onPress={onAddProfile} />,
    });
    edges.push({ x1: centerX, y1: selfMidY, x2: addX, y2: addY + ADD_NODE_W / 2, dashed: true });

    // Other adult members to the left
    let leftX = -(PERSON_NODE_W + H_GAP);
    let minSideX = leftX;
    others.forEach((member, i) => {
      const y = 0;
      nodes.push({
        key: `member-${member.id}`,
        x: leftX,
        y,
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
      edges.push({ x1: 0, y1: selfMidY, x2: leftX + PERSON_NODE_W, y2: y + PERSON_NODE_H / 2 });
      leftX -= PERSON_NODE_W + H_GAP;
      minSideX = leftX + PERSON_NODE_W + H_GAP;
    });

    // Pending invitations further left
    invitations.forEach((inv, i) => {
      const x = minSideX - (PERSON_NODE_W + H_GAP) * (i + 1);
      nodes.push({
        key: `inv-${inv.id}`,
        x,
        y: 0,
        w: PERSON_NODE_W,
        h: PERSON_NODE_H,
        el: (
          <PersonNode
            width={PERSON_NODE_W}
            data={{
              id: inv.id,
              name: inv.name,
              roleLabel: 'Invitation',
              avatarUrl: null,
            }}
            onPress={() => onAcceptInvitation(inv)}
          />
        ),
      });
      edges.push({ x1: 0, y1: selfMidY, x2: x + PERSON_NODE_W, y2: PERSON_NODE_H / 2, dashed: true });
    });

    // Children row below, centered under the household node
    if (children.length > 0) {
      const totalW = children.length * PERSON_NODE_W + (children.length - 1) * H_GAP;
      const startX = centerX - totalW / 2;
      const childY = selfBottom + V_GAP;
      children.forEach((child, i) => {
        const x = startX + i * (PERSON_NODE_W + H_GAP);
        nodes.push({
          key: `child-${child.id}`,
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
        edges.push({ x1: centerX, y1: selfBottom, x2: x + PERSON_NODE_W / 2, y2: childY });
      });
    }

    const allX = nodes.flatMap((n) => [n.x, n.x + n.w]);
    const allY = nodes.flatMap((n) => [n.y, n.y + n.h]);
    const minX = Math.min(...allX) - CANVAS_PAD;
    const minY = Math.min(...allY) - CANVAS_PAD;
    const maxX = Math.max(...allX) + CANVAS_PAD;
    const maxY = Math.max(...allY) + CANVAS_PAD;

    return { nodes, edges, offsetX: -minX, offsetY: -minY, width: maxX - minX, height: maxY - minY };
  }, [selfProfile, householdName, members, children, invitations, activeProfileId, activeChildId, onOpenProfile, onOpenChild, onOpenMember, onAddProfile, onAcceptInvitation]);

  // Center the household node once the initial size is known
  useEffect(() => {
    if (layout && contentSize.w > 0 && scrollRef.current) {
      scrollRef.current.scrollTo({
        x: Math.max(0, (layout.width - contentSize.w) / 2),
        y: Math.max(0, (layout.height - contentSize.h) / 2),
        animated: false,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout?.width, layout?.height, contentSize.w, contentSize.h]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#0ea5e9" />
      </View>
    );
  }

  if (!selfProfile || !layout) {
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
      contentContainerStyle={{ width: layout.width, height: layout.height }}
      onLayout={(e) => setContentSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      scrollEventThrottle={16}
      maximumZoomScale={1}
      minimumZoomScale={1}
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
    >
      <View style={{ flex: 1 }}>
        {/* Edge layer */}
        <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
          {layout.edges.map((e, i) => {
            const x1 = e.x1 + layout.offsetX;
            const y1 = e.y1 + layout.offsetY;
            const x2 = e.x2 + layout.offsetX;
            const y2 = e.y2 + layout.offsetY;
            const midY = (y1 + y2) / 2;
            const vertical = Math.abs(y2 - y1) > Math.abs(x2 - x1) * 0.8;
            const d = vertical
              ? `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`
              : `M ${x1} ${y1} C ${(x1 + x2) / 2} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2} ${y2}`;
            return (
              <Path
                key={i}
                d={d}
                stroke={e.dashed ? '#cbd5e1' : '#bae6fd'}
                strokeWidth={2}
                strokeDasharray={e.dashed ? '5,4' : undefined}
                fill="none"
              />
            );
          })}
        </Svg>
        {/* Node layer */}
        {layout.nodes.map((n) => (
          <View
            key={n.key}
            style={{
              position: 'absolute',
              left: n.x + layout.offsetX,
              top: n.y + layout.offsetY,
              width: n.w,
              height: n.h,
            }}
          >
            {n.el}
          </View>
        ))}
      </View>
    </ScrollView>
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
});
