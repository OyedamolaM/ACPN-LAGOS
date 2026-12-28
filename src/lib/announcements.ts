import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type PublicAnnouncement = { id: string; title: string; summary: string; body: string; category: string; published_at: string; image_url: string; author_name: string; images: string[] };

export async function getPublicAnnouncements(offset = 0, limit = 3): Promise<{ items: PublicAnnouncement[]; failed: boolean }> {
  try {
    const client = await createSupabaseServerClient();
    const { data, error } = await client.from("chapter_announcements").select("id,title,summary,body,category,published_at,image_url,author_name,images")
      .eq("status", "published").lte("published_at", new Date().toISOString())
      .order("published_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + limit - 1);
    if (error) throw error;
    return { items: (data ?? []) as PublicAnnouncement[], failed: false };
  } catch {
    return { items: [], failed: true };
  }
}

export async function getPublicAnnouncement(id: string): Promise<{ item: PublicAnnouncement | null; failed: boolean }> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return { item: null, failed: false };
  try {
    const client = await createSupabaseServerClient();
    const { data, error } = await client.from("chapter_announcements").select("id,title,summary,body,category,published_at,image_url,author_name,images")
      .eq("id", id).eq("status", "published").lte("published_at", new Date().toISOString()).maybeSingle();
    if (error) throw error;
    return { item: data as PublicAnnouncement | null, failed: false };
  } catch {
    return { item: null, failed: true };
  }
}

export function announcementDate(value: string) {
  return new Intl.DateTimeFormat("en-NG", { dateStyle: "long", timeZone: "Africa/Lagos" }).format(new Date(value));
}
