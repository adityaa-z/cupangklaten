'use client';

import { useState, useEffect } from 'react';

const DEFAULT_SETTINGS = {
  show_member_page: true,
  show_top_spender_page: true,
};

let inflightPromise = null;
let cachedSettings = null;
let cachedAt = 0;

function fetchSettingsShared() {
  const now = Date.now();
  if (cachedSettings && now - cachedAt < 10000) {
    return Promise.resolve(cachedSettings);
  }
  if (!inflightPromise) {
    inflightPromise = fetch('/api/site-settings/', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : DEFAULT_SETTINGS))
      .then((data) => {
        cachedSettings = {
          show_member_page: data?.show_member_page !== false,
          show_top_spender_page: data?.show_top_spender_page !== false,
        };
        cachedAt = Date.now();
        return cachedSettings;
      })
      .catch(() => DEFAULT_SETTINGS)
      .finally(() => {
        inflightPromise = null;
      });
  }
  return inflightPromise;
}

export function invalidateSiteSettingsCache() {
  cachedSettings = null;
  cachedAt = 0;
}

export function useSiteSettings() {
  const [settings, setSettings] = useState(cachedSettings || DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(!!cachedSettings);

  useEffect(() => {
    let active = true;
    fetchSettingsShared().then((data) => {
      if (active) {
        setSettings(data);
        setLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  return { settings, loaded };
}
