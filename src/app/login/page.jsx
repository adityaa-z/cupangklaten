'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import '@/app/homepage.css';
import '@/app/daftar-peserta/daftar-peserta.css';

export default function LoginPage() {
  const router = useRouter();
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await signIn('credentials', {
        redirect: false,
        email: formData.email,
        password: formData.password,
      });

      if (res?.error) {
        setError('Email atau password salah!');
      } else {
        router.push('/');
        router.refresh();
      }
    } catch {
      setError('Terjadi kesalahan. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="dp-page">
      <Navbar />

      <main className="dp-main" style={{ maxWidth: '460px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        <div className="dp-card" style={{ marginBottom: 0 }}>
          <div style={{ textAlign: 'center', marginBottom: '22px' }}>
            <div className="dp-kicker" style={{ justifyContent: 'center' }}>
              <span>CANS.BETTA X CUPANGKLATEN</span>
            </div>
            <h1 className="dp-title" style={{ fontSize: '2rem', marginBottom: '6px' }}>Masuk Akun</h1>
            <p className="dp-subtitle" style={{ fontSize: '13px' }}>
              Login untuk melihat saldo deposit pribadi atau mengakses panel Admin.
            </p>
          </div>

          {error && (
            <div style={{ backgroundColor: 'rgba(239, 68, 68, 0.14)', border: '1px solid rgba(239, 68, 68, 0.4)', color: '#ef4444', padding: '10px 12px', borderRadius: '9px', marginBottom: '16px', fontSize: '13px', textAlign: 'center' }}>
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={() => signIn('google', { callbackUrl: '/' })}
            className="dp-btn dp-btn-primary"
            style={{ width: '100%', padding: '12px 16px', marginBottom: '16px' }}
          >
            <i className="fab fa-google" />
            <span>Masuk dengan Google</span>
          </button>

          <div style={{ display: 'flex', alignItems: 'center', margin: '14px 0' }}>
            <div style={{ flex: 1, height: '1px', background: 'var(--ed-rule-strong)' }} />
            <span style={{ padding: '0 10px', color: 'var(--ed-ink-muted)', fontSize: '11px', fontFamily: 'var(--font-mono), monospace' }}>ATAU EMAIL</span>
            <div style={{ flex: 1, height: '1px', background: 'var(--ed-rule-strong)' }} />
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label className="dp-label" htmlFor="login-email">Email</label>
              <input
                id="login-email"
                type="email"
                name="email"
                className="dp-input"
                value={formData.email}
                onChange={handleChange}
                required
                placeholder="nama@email.com"
              />
            </div>

            <div>
              <label className="dp-label" htmlFor="login-pass">Password</label>
              <input
                id="login-pass"
                type="password"
                name="password"
                className="dp-input"
                value={formData.password}
                onChange={handleChange}
                required
                placeholder="Masukkan password"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="dp-btn dp-btn-outline"
              style={{ width: '100%', padding: '12px 16px', marginTop: '2px' }}
            >
              {loading ? 'Memproses...' : 'Masuk dengan Email'}
            </button>
          </form>

          <div style={{ marginTop: '18px', paddingTop: '16px', borderTop: '1px solid var(--ed-rule)', display: 'flex', flexDirection: 'column', gap: '10px', textAlign: 'center' }}>
            <Link href="/" className="dp-btn dp-btn-outline" style={{ width: '100%', fontSize: '12.5px' }}>
              <i className="fas fa-arrow-left" />
              <span>Lihat Katalog &amp; Stok Tanpa Login</span>
            </Link>
            <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--ed-ink-muted)' }}>
              Belum punya akun?{' '}
              <Link href="/daftar-peserta" style={{ color: 'var(--ed-ink)', fontWeight: 600 }}>
                Daftar Anggota Member
              </Link>
            </p>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
