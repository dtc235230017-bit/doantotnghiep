import { useEffect, useState } from 'react';
import { api } from './api.js';

export function useSpaProfile(enabled = true) {
  const [spa, setSpa] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    async function load() {
      try {
        const profile = await api('/spa', 'GET', undefined, controller.signal);
        setSpa(profile);
        setError('');
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    window.addEventListener('focus', load);
    return () => {
      controller.abort();
      window.removeEventListener('focus', load);
    };
  }, [enabled]);
  return { spa, error, loading };
}

export const telephoneHref = phone => 'tel:' + phone.replace(/[^+\d]/g, '');

export function displayTelephone(phone) {
  const digits = telephoneHref(phone).slice(4);
  return /^0\d{9}$/.test(digits) ? digits.replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3') : phone;
}

export function hoursLabel({ open, close }) {
  const time = value => String(Math.floor(value / 60)).padStart(2, '0') + ':' + String(value % 60).padStart(2, '0');
  return Number.isInteger(open) && Number.isInteger(close) ? time(open) + '–' + time(close) : '';
}
