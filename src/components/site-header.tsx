'use client';

// Header global bersama (scanner & halaman lama) — kini memakai NavBar terminal
// agar navigasi konsisten di seluruh modul.

import { NavBar } from '@/components/terminal/nav-bar';
import type { WsStatus } from '@/hooks/use-liquidations';

export function SiteHeader({ demo, ws = 'connecting' }: { demo: boolean; ws?: WsStatus }) {
  return <NavBar demo={demo} ws={ws} query="" onQuery={() => {}} onSearchEnter={() => {}} />;
}
