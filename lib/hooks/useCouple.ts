"use client";

import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import type { CoupleInvite, CoupleMember, MyCouple } from "@/lib/supabase/rpc";

export interface CoupleState {
  loading: boolean;
  uid: string | null;
  couple: MyCouple | null;
  members: CoupleMember[];
  invites: CoupleInvite[];
  /** The other member (if the couple is complete). */
  partner: CoupleMember | null;
  isComplete: boolean;
  refresh: () => void;
}

/**
 * Loads the caller's couple, members and invites. Subscribes to
 * couple_members changes so both clients update when a partner joins.
 */
export function useCouple(): CoupleState {
  const [loading, setLoading] = useState(true);
  const [uid, setUid] = useState<string | null>(null);
  const [couple, setCouple] = useState<MyCouple | null>(null);
  const [members, setMembers] = useState<CoupleMember[]>([]);
  const [invites, setInvites] = useState<CoupleInvite[]>([]);
  const [nonce, setNonce] = useState(0);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    const supabase = getSupabaseBrowser();

    async function load() {
      const { data: auth } = await supabase.auth.getUser();
      const myId = auth.user?.id ?? null;
      if (cancelled) return;
      setUid(myId);
      if (!myId) {
        setCouple(null);
        setMembers([]);
        setInvites([]);
        setLoading(false);
        return;
      }

      const { data: membership } = await supabase
        .from("couple_members")
        .select("couple_id, role, joined_at")
        .eq("profile_id", myId)
        .maybeSingle();

      if (!membership || cancelled) {
        if (!cancelled) {
          setCouple(null);
          setMembers([]);
          setInvites([]);
          setLoading(false);
        }
        return;
      }

      const coupleId = membership.couple_id as string;

      const [coupleRes, membersRes, invitesRes] = await Promise.all([
        supabase.from("couples").select("id,name,status,created_at").eq("id", coupleId).single(),
        supabase
          .from("couple_members")
          .select("profile_id, role, joined_at")
          .eq("couple_id", coupleId),
        supabase
          .from("couple_invites")
          .select("id,status,expires_at,created_at")
          .eq("couple_id", coupleId)
          .order("created_at", { ascending: false }),
      ]);

      if (cancelled) return;

      const memberIds = (membersRes.data ?? []).map(
        (m: { profile_id: string }) => m.profile_id,
      );
      const { data: profiles } = memberIds.length
        ? await supabase
            .from("profiles")
            .select("id, display_name, last_seen_at")
            .in("id", memberIds)
        : { data: [] as { id: string; display_name: string; last_seen_at: string | null }[] };

      if (cancelled) return;

      const profileMap = new Map(
        ((profiles ?? []) as { id: string; display_name: string; last_seen_at: string | null }[]).map(
          (p) => [p.id, p],
        ),
      );
      const enriched: CoupleMember[] = ((membersRes.data ?? []) as {
        profile_id: string;
        role: CoupleMember["role"];
        joined_at: string;
      }[]).map((m) => {
        const p = profileMap.get(m.profile_id);
        return {
          profile_id: m.profile_id,
          role: m.role,
          joined_at: m.joined_at,
          display_name: p?.display_name ?? "Partner",
          last_seen_at: p?.last_seen_at ?? null,
        };
      });

      setCouple((coupleRes.data as MyCouple) ?? null);
      setMembers(enriched);
      setInvites((invitesRes.data as CoupleInvite[]) ?? []);
      setLoading(false);
    }

    void load();

    // Live updates when the partner joins/leaves.
    const channel = supabase
      .channel("couple-members-watch")
      .on(
        "postgres_changes",
        { event: "*", schema: "luvia", table: "couple_members" },
        () => refresh(),
      )
      .subscribe();

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [nonce, refresh]);

  const partner = members.find((m) => m.profile_id !== uid) ?? null;
  const isComplete = members.length >= 2 && !!couple;

  return { loading, uid, couple, members, invites, partner, isComplete, refresh };
}
