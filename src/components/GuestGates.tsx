'use client';

// Un singur punct de montare in layout pentru tot ce tine de accesul vizitatorilor.

import ListenGateSync from '@/components/ListenGateSync';
import LoginRequiredModal from '@/components/LoginRequiredModal';
import GuestPageGuard from '@/components/GuestPageGuard';

export default function GuestGates() {
  return (
    <>
      <ListenGateSync />
      <GuestPageGuard />
      <LoginRequiredModal />
    </>
  );
}
