'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function AdminRakRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/admin?tab=Virtual%20Rak');
  }, [router]);

  return (
    <div style={{ minHeight: '100vh', background: '#0a0a0a', color: '#a1a1aa', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13.5px' }}>
      Membuka manajemen Virtual Rak di Admin Panel...
    </div>
  );
}
