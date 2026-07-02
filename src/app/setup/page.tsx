'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { completeSetup } from '@/app/actions';

export default function SetupPage() {
  const router = useRouter();
  const [loading, setLoading] = React.useState(false);
  const [error, setError]     = React.useState('');
  const [form, setForm] = React.useState({
    babyName:      '',
    babyBirthdate: '',
    name:          '',
    email:         '',
    password:      '',
  });

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    const result = await completeSetup(form);
    if (result.ok) {
      router.push('/login');
    } else {
      setError(result.error ?? 'Setup failed.');
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="card w-full max-w-sm space-y-4 p-6">
        <div className="space-y-1 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-500 text-2xl">
            👶
          </div>
          <h1 className="text-2xl font-bold">Welcome to BabySteps</h1>
          <p className="text-sm text-stone-500">
            One-time setup — tell us about your baby and create the first (admin) account.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="label">Baby&apos;s name</label>
            <input className="input" value={form.babyName} onChange={set('babyName')} required />
          </div>
          <div>
            <label className="label">Date of birth</label>
            <input className="input" type="date" value={form.babyBirthdate} onChange={set('babyBirthdate')} required />
          </div>
          <hr className="border-orange-100" />
          <div>
            <label className="label">Your name</label>
            <input className="input" value={form.name} onChange={set('name')} required />
          </div>
          <div>
            <label className="label">Email</label>
            <input className="input" type="email" value={form.email} onChange={set('email')} required />
          </div>
          <div>
            <label className="label">Password (min 8 characters)</label>
            <input className="input" type="password" minLength={8} value={form.password} onChange={set('password')} required />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button
            className="btn w-full bg-orange-500 py-3 text-white hover:bg-orange-600"
            type="submit"
            disabled={loading}
          >
            {loading ? 'Setting up…' : 'Create & Continue'}
          </button>
        </form>

        <p className="text-center text-xs text-stone-400">
          You can add the rest of the family in Settings afterwards.
        </p>
      </div>
    </div>
  );
}
