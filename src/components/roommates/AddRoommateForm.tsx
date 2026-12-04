import React, { useState } from 'react';

interface AddRoommateFormProps {
  onAdd: (name: string, email: string, role: 'member' | 'admin') => void;
  onCancel: () => void;
}

export const AddRoommateForm: React.FC<AddRoommateFormProps> = ({ onAdd, onCancel }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'member' | 'admin'>('member');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAdd(name.trim(), email.trim(), role);
    setName('');
    setEmail('');
  };

  return (
    <form onSubmit={handleSubmit} className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-zinc-200">New Roommate Details</span>
        <button
          type="button"
          onClick={onCancel}
          className="text-zinc-500 hover:text-zinc-300 text-xs"
        >
          Cancel
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Full Name</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Jordan Lee"
            className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-brand-500"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Email (Optional)</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="jordan@example.com"
            className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-brand-500"
          />
        </div>
      </div>

      <div className="flex items-center justify-between pt-1">
        <div className="flex items-center gap-3 text-xs">
          <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
            <input
              type="radio"
              name="role"
              checked={role === 'member'}
              onChange={() => setRole('member')}
              className="accent-brand-500"
            />
            <span>Roommate (Member)</span>
          </label>
          <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
            <input
              type="radio"
              name="role"
              checked={role === 'admin'}
              onChange={() => setRole('admin')}
              className="accent-brand-500"
            />
            <span>Co-Admin</span>
          </label>
        </div>

        <button
          type="submit"
          className="px-4 py-1.5 rounded-xl bg-brand-500 hover:bg-brand-400 text-black font-bold text-xs shadow-glow transition-colors"
        >
          Save Roommate
        </button>
      </div>
    </form>
  );
};
