import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { getAdminCredentials, upsertCredential, deleteCredential } from '../lib/supabase';
import type { AdminCredential } from '../lib/supabase';
import { ArrowLeft, Key, Plus, Trash2, Eye, EyeOff, Save, Shield, Lock } from 'lucide-react';

interface AdminDashboardProps {
  onBack: () => void;
}

export function AdminDashboard({ onBack }: AdminDashboardProps) {
  const { user, isAdmin, signOut } = useAuth();
  const [credentials, setCredentials] = useState<AdminCredential[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showValues, setShowValues] = useState<Record<string, boolean>>({});
  const [newCred, setNewCred] = useState({ keyName: '', keyValue: '', description: '' });
  const [showNewForm, setShowNewForm] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isAdmin) {
      loadCredentials();
    }
  }, [isAdmin]);

  const loadCredentials = async () => {
    setIsLoading(true);
    const creds = await getAdminCredentials();
    setCredentials(creds);
    setIsLoading(false);
  };

  const handleToggleVisibility = (id: string) => {
    setShowValues((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSaveNew = async () => {
    if (!newCred.keyName || !newCred.keyValue) return;
    setSaving(true);
    const success = await upsertCredential(newCred.keyName, newCred.keyValue, newCred.description);
    if (success) {
      await loadCredentials();
      setNewCred({ keyName: '', keyValue: '', description: '' });
      setShowNewForm(false);
    }
    setSaving(false);
  };



  const handleDelete = async (keyName: string) => {
    if (!confirm(`Delete credential "${keyName}"?`)) return;
    const success = await deleteCredential(keyName);
    if (success) {
      await loadCredentials();
    }
  };

  const maskValue = (value: string) => {
    if (value.length <= 8) return '*'.repeat(value.length);
    return value.slice(0, 4) + '*'.repeat(value.length - 8) + value.slice(-4);
  };

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#000008] flex items-center justify-center p-4">
        <div className="backdrop-blur-xl bg-white/5 border border-white/10 rounded-2xl p-8 max-w-md w-full text-center">
          <Lock className="w-16 h-16 text-rose-400 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-white mb-2">Access Denied</h1>
          <p className="text-white/60 mb-6">You don't have permission to access this page.</p>
          <button
            onClick={onBack}
            className="px-6 py-3 bg-white/10 hover:bg-white/20 text-white rounded-xl transition-colors"
          >
            Return Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#000008] p-4 md:p-8">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <button
            onClick={onBack}
            className="flex items-center gap-2 text-white/60 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Back to Orbital V1</span>
          </button>
          <div className="flex items-center gap-4">
            <span className="text-white/40 text-sm">{user?.email}</span>
            <button
              onClick={signOut}
              className="px-4 py-2 text-sm text-white/60 hover:text-white transition-colors"
            >
              Sign Out
            </button>
          </div>
        </div>

        <div className="backdrop-blur-xl bg-white/5 border border-white/10 rounded-2xl p-6 md:p-8 mb-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-3 bg-cyan-500/20 rounded-xl">
              <Shield className="w-6 h-6 text-cyan-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white">Admin Dashboard</h1>
              <p className="text-white/40 text-sm">Manage API keys and credentials</p>
            </div>
          </div>

          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-medium text-white flex items-center gap-2">
              <Key className="w-5 h-5 text-amber-400" />
              Stored Credentials
            </h2>
            <button
              onClick={() => setShowNewForm(true)}
              className="flex items-center gap-2 px-4 py-2 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-400 rounded-xl transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add New
            </button>
          </div>

          {isLoading ? (
            <div className="text-center py-12">
              <div className="w-8 h-8 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
              <p className="text-white/40">Loading credentials...</p>
            </div>
          ) : (
            <div className="space-y-4">
              {showNewForm && (
                <div className="backdrop-blur-md bg-cyan-500/10 border border-cyan-500/30 rounded-xl p-4">
                  <h3 className="text-sm font-medium text-cyan-400 mb-4">New Credential</h3>
                  <div className="grid gap-4">
                    <input
                      type="text"
                      placeholder="Key Name (e.g., stripe_api_key)"
                      value={newCred.keyName}
                      onChange={(e) => setNewCred((prev) => ({ ...prev, keyName: e.target.value }))}
                      className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/30 focus:outline-none focus:border-cyan-500/50"
                    />
                    <input
                      type="text"
                      placeholder="Key Value"
                      value={newCred.keyValue}
                      onChange={(e) => setNewCred((prev) => ({ ...prev, keyValue: e.target.value }))}
                      className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/30 focus:outline-none focus:border-cyan-500/50"
                    />
                    <input
                      type="text"
                      placeholder="Description (optional)"
                      value={newCred.description}
                      onChange={(e) => setNewCred((prev) => ({ ...prev, description: e.target.value }))}
                      className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/30 focus:outline-none focus:border-cyan-500/50"
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={handleSaveNew}
                        disabled={saving || !newCred.keyName || !newCred.keyValue}
                        className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-cyan-500 hover:bg-cyan-600 disabled:bg-cyan-500/50 text-white rounded-xl transition-colors"
                      >
                        <Save className="w-4 h-4" />
                        {saving ? 'Saving...' : 'Save'}
                      </button>
                      <button
                        onClick={() => {
                          setShowNewForm(false);
                          setNewCred({ keyName: '', keyValue: '', description: '' });
                        }}
                        className="px-4 py-3 bg-white/10 hover:bg-white/20 text-white rounded-xl transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {credentials.length === 0 ? (
                <div className="text-center py-12 text-white/40">
                  <Key className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>No credentials stored yet</p>
                </div>
              ) : (
                credentials.map((cred) => (
                  <div
                    key={cred.id}
                    className="backdrop-blur-md bg-white/5 border border-white/10 rounded-xl p-4"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-white font-medium">{cred.key_name}</span>
                          {cred.description && (
                            <span className="text-white/40 text-sm">- {cred.description}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <code className="text-sm text-cyan-400 bg-white/5 px-2 py-1 rounded font-mono">
                            {showValues[cred.id] ? cred.key_value : maskValue(cred.key_value)}
                          </code>
                          <button
                            onClick={() => handleToggleVisibility(cred.id)}
                            className="p-1 text-white/40 hover:text-white transition-colors"
                          >
                            {showValues[cred.id] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                        <p className="text-white/30 text-xs mt-2">
                          Updated: {new Date(cred.updated_at).toLocaleString()}
                        </p>
                      </div>
                      <button
                        onClick={() => handleDelete(cred.key_name)}
                        className="p-2 text-rose-400/60 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <div className="text-center text-white/30 text-sm">
          Credentials are stored securely and used by edge functions.
        </div>
      </div>
    </div>
  );
}
