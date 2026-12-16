'use client';

// Ultimele bloguri si ultimele marturii (cu numarul total din fiecare), pentru ecranele Launcher 07/08 si pentru
// panoul editorial de pe desktop. O singura incarcare, pastrata in memorie cat timp aplicatia ramane deschisa.

import { useEffect, useState } from 'react';
import { getSupabaseClient } from '@/lib/supabase';

export interface FeedRow {
  id: string;
  slug: string;
  title: string;
  image_url?: string | null;
  created_at: string;
  [key: string]: unknown;
}

export interface HomeFeed {
  blogs: FeedRow[];
  tests: FeedRow[];
  blogCount: number | null;
  testCount: number | null;
  loading: boolean;
}

const LIMIT = 8;
const COLS = 'id, slug, title, title_de, title_en, title_ro, title_ru, image_url, created_at';
const WITH_EXCERPT = `${COLS}, excerpt, excerpt_de, excerpt_en, excerpt_ro, excerpt_ru`;
const FALLBACK = 'id, slug, title, image_url, created_at';

let cached: HomeFeed | null = null;
let cachedAt = 0;

async function load(): Promise<HomeFeed> {
  const sb = getSupabaseClient();
  const latest = async (table: 'blog_posts' | 'testimonies') => {
    for (const cols of [WITH_EXCERPT, `${COLS}, excerpt`, COLS, FALLBACK]) {
      const res = await sb.from(table).select(cols).eq('published', true).order('created_at', { ascending: false }).limit(LIMIT);
      if (!res.error) return (res.data ?? []) as unknown as FeedRow[];
    }
    return [] as FeedRow[];
  };
  const count = async (table: 'blog_posts' | 'testimonies') => {
    const res = await sb.from(table).select('id', { count: 'exact', head: true }).eq('published', true);
    return res.error ? null : res.count;
  };
  const [blogs, tests, blogCount, testCount] = await Promise.all([latest('blog_posts'), latest('testimonies'), count('blog_posts'), count('testimonies')]);
  return { blogs, tests, blogCount, testCount, loading: false };
}

/** Rezumatul unui text in limba cititorului; gol daca nu exista unul scris pentru limba aceea. */
export function excerptOf(row: FeedRow, lang: string): string {
  const pick = (k: string) => (typeof row[k] === 'string' ? (row[k] as string).trim() : '');
  const mine = pick(`excerpt_${lang}`);
  if (mine) return mine;
  return lang === 'ro' ? pick('excerpt') : '';
}

export function useHomeFeed(): HomeFeed {
  const [feed, setFeed] = useState<HomeFeed>(cached ?? { blogs: [], tests: [], blogCount: null, testCount: null, loading: true });

  useEffect(() => {
    let alive = true;
    if (cached && Date.now() - cachedAt < 60_000) {
      setFeed(cached);
      return;
    }
    void load()
      .then((f) => {
        cached = f;
        cachedAt = Date.now();
        if (alive) setFeed(f);
      })
      .catch(() => alive && setFeed((p) => ({ ...p, loading: false })));
    return () => {
      alive = false;
    };
  }, []);

  return feed;
}
