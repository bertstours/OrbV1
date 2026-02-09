import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus, Trash2, Star, ChevronLeft, TrendingUp, Power
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { OrbitalLogo } from '../components/OrbitalLogo';

interface Asset {
  id: string;
  symbol: string;
  name: string;
  is_enabled: boolean;
  is_featured: boolean;
  binance_symbol: string;
  display_order: number;
}

interface NewAsset {
  symbol: string;
  name: string;
  binance_symbol: string;
}

export const AssetManagementPanel = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [assets, setAssets] = useState<Asset[]>([]);
  const [newAsset, setNewAsset] = useState<NewAsset>({ symbol: '', name: '', binance_symbol: '' });
  const [showAddForm, setShowAddForm] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      navigate('/login');
      return;
    }

    if (user.email !== 'babar.by@gmail.com') {
      navigate('/orbital');
      return;
    }

    loadAssets();

    const channel = supabase
      .channel('asset-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'assets' },
        () => loadAssets()
      )
      .subscribe();

    return () => {
      channel.unsubscribe();
    };
  }, [user, navigate]);

  const loadAssets = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('assets')
        .select('*')
        .order('display_order');

      if (!error && data) {
        setAssets(data);
      }
    } catch (err) {
      console.error('Failed to load assets:', err);
      setMessage({ type: 'error', text: 'Failed to load assets' });
    } finally {
      setLoading(false);
    }
  };

  const addAsset = async () => {
    if (!newAsset.symbol || !newAsset.name || !newAsset.binance_symbol) {
      setMessage({ type: 'error', text: 'All fields are required' });
      return;
    }

    if (assets.length >= 3) {
      setMessage({ type: 'error', text: 'Maximum 3 assets allowed initially' });
      return;
    }

    try {
      const { error } = await supabase
        .from('assets')
        .insert({
          symbol: newAsset.symbol.toUpperCase(),
          name: newAsset.name,
          binance_symbol: newAsset.binance_symbol.toUpperCase(),
          is_enabled: true,
          is_featured: false,
          display_order: assets.length + 1
        });

      if (!error) {
        await createAgentConfigForAsset(newAsset.symbol.toUpperCase());
        setMessage({ type: 'success', text: `${newAsset.symbol} added successfully` });
        setNewAsset({ symbol: '', name: '', binance_symbol: '' });
        setShowAddForm(false);
        loadAssets();
      } else {
        setMessage({ type: 'error', text: error.message });
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Failed to add asset' });
    }
  };

  const createAgentConfigForAsset = async (symbol: string) => {
    await supabase
      .from('agent_config')
      .insert({
        asset_symbol: symbol,
        beta: 0.382,
        tau: 0.95,
        deep_allocation_percent: 50,
        master_kill_switch: false,
        deep_auto_pilot: false,
        deep_status: 'IDLE'
      });
  };

  const toggleAssetEnabled = async (assetId: string, currentState: boolean) => {
    try {
      const { error } = await supabase
        .from('assets')
        .update({ is_enabled: !currentState })
        .eq('id', assetId);

      if (!error) {
        setMessage({
          type: 'success',
          text: `Asset ${!currentState ? 'enabled' : 'disabled'}`
        });
        loadAssets();
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Failed to update asset' });
    }
  };

  const setFeaturedAsset = async (assetId: string) => {
    try {
      await supabase
        .from('assets')
        .update({ is_featured: false })
        .neq('id', assetId);

      const { error } = await supabase
        .from('assets')
        .update({ is_featured: true })
        .eq('id', assetId);

      if (!error) {
        setMessage({ type: 'success', text: 'Featured asset updated' });
        loadAssets();
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Failed to set featured asset' });
    }
  };

  const deleteAsset = async (assetId: string, symbol: string) => {
    if (symbol === 'BTC') {
      setMessage({ type: 'error', text: 'Cannot delete BTC' });
      return;
    }

    if (!confirm(`Are you sure you want to delete ${symbol}? This will remove all associated data.`)) {
      return;
    }

    try {
      const { error } = await supabase
        .from('assets')
        .delete()
        .eq('id', assetId);

      if (!error) {
        setMessage({ type: 'success', text: `${symbol} deleted` });
        loadAssets();
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Failed to delete asset' });
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white p-3 pb-16">
      <header className="mb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link to="/admin" className="text-white/50 hover:text-white transition-colors">
              <ChevronLeft className="w-6 h-6" />
            </Link>
            <OrbitalLogo size={56} intensity={0.5} />
            <div>
              <h1 className="text-3xl font-black tracking-tight bg-gradient-to-r from-cyan-400 via-blue-400 to-purple-400 bg-clip-text text-transparent">
                ASSET MANAGEMENT
              </h1>
              <p className="text-sm font-light text-gray-400 tracking-[0.3em] text-center">
                multi-asset orchestration
              </p>
            </div>
          </div>

          <button
            onClick={() => setShowAddForm(!showAddForm)}
            className="px-4 py-2 bg-cyan-500/20 border border-cyan-500/50 text-cyan-400 rounded-lg font-bold hover:bg-cyan-500/30 transition-all flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            ADD ASSET
          </button>
        </div>
      </header>

      <AnimatePresence>
        {message && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className={`mb-3 p-3 rounded-lg border text-center ${message.type === 'success'
                ? 'bg-green-500/10 border-green-500/30 text-green-400'
                : 'bg-red-500/10 border-red-500/30 text-red-400'
              }`}
          >
            {message.text}
          </motion.div>
        )}
      </AnimatePresence>

      {showAddForm && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="mb-3 bg-black/60 backdrop-blur-xl rounded-xl p-4 border border-cyan-500/30"
        >
          <h3 className="text-lg font-bold text-cyan-400 mb-3">Add New Asset</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
            <div>
              <label className="text-xs text-gray-400 mb-1 block">Symbol</label>
              <input
                type="text"
                placeholder="ETH"
                value={newAsset.symbol}
                onChange={e => setNewAsset(prev => ({ ...prev, symbol: e.target.value.toUpperCase() }))}
                className="w-full px-3 py-2 bg-black/60 border border-gray-600 rounded text-sm text-white placeholder-gray-500 focus:border-cyan-400 focus:outline-none"
                maxLength={10}
              />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1 block">Name</label>
              <input
                type="text"
                placeholder="Ethereum"
                value={newAsset.name}
                onChange={e => setNewAsset(prev => ({ ...prev, name: e.target.value }))}
                className="w-full px-3 py-2 bg-black/60 border border-gray-600 rounded text-sm text-white placeholder-gray-500 focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1 block">Binance Symbol</label>
              <input
                type="text"
                placeholder="ETHUSDT"
                value={newAsset.binance_symbol}
                onChange={e => setNewAsset(prev => ({ ...prev, binance_symbol: e.target.value.toUpperCase() }))}
                className="w-full px-3 py-2 bg-black/60 border border-gray-600 rounded text-sm text-white placeholder-gray-500 focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={addAsset}
              className="flex-1 py-2 bg-cyan-500/20 border border-cyan-500/50 text-cyan-400 rounded font-bold hover:bg-cyan-500/30 transition-all"
            >
              CREATE ASSET
            </button>
            <button
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 bg-gray-700/30 border border-gray-600 text-gray-400 rounded font-bold hover:bg-gray-700/50 transition-all"
            >
              CANCEL
            </button>
          </div>
        </motion.div>
      )}

      <div className="grid grid-cols-1 gap-3">
        {assets.map(asset => (
          <motion.div
            key={asset.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className={`bg-black/60 backdrop-blur-xl rounded-xl p-4 border ${asset.is_featured
                ? 'border-yellow-500/50 shadow-lg shadow-yellow-500/20'
                : 'border-gray-700'
              }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className={`w-12 h-12 rounded-full flex items-center justify-center font-black text-lg ${asset.is_enabled
                    ? 'bg-gradient-to-br from-cyan-500/20 to-blue-500/20 text-cyan-400'
                    : 'bg-gray-800 text-gray-600'
                  }`}>
                  {asset.symbol}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-xl font-black text-white">{asset.name}</h3>
                    {asset.is_featured && (
                      <Star className="w-4 h-4 text-yellow-400 fill-yellow-400" />
                    )}
                  </div>
                  <p className="text-xs text-gray-500">{asset.binance_symbol}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setFeaturedAsset(asset.id)}
                  disabled={asset.is_featured}
                  className={`px-3 py-2 rounded-lg font-bold text-xs transition-all flex items-center gap-2 ${asset.is_featured
                      ? 'bg-yellow-500/30 border border-yellow-400 text-yellow-400 cursor-not-allowed'
                      : 'bg-yellow-500/10 border border-yellow-500/30 text-yellow-400 hover:bg-yellow-500/20'
                    }`}
                >
                  <Star className="w-3 h-3" />
                  {asset.is_featured ? 'FEATURED' : 'SET FEATURED'}
                </button>

                <button
                  onClick={() => toggleAssetEnabled(asset.id, asset.is_enabled)}
                  className={`px-3 py-2 rounded-lg font-bold text-xs transition-all flex items-center gap-2 ${asset.is_enabled
                      ? 'bg-green-500/30 border border-green-400 text-green-400'
                      : 'bg-gray-700/30 border border-gray-600 text-gray-400'
                    }`}
                >
                  <Power className="w-3 h-3" />
                  {asset.is_enabled ? 'ENABLED' : 'DISABLED'}
                </button>

                {asset.symbol !== 'BTC' && (
                  <button
                    onClick={() => deleteAsset(asset.id, asset.symbol)}
                    className="p-2 bg-red-500/10 border border-red-500/30 text-red-400 rounded-lg hover:bg-red-500/20 transition-all"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-gray-800">
              <div className="grid grid-cols-4 gap-3 text-center">
                <div className="bg-black/40 rounded-lg p-2">
                  <div className="text-xs text-gray-400">Status</div>
                  <div className={`text-sm font-bold ${asset.is_enabled ? 'text-green-400' : 'text-gray-600'}`}>
                    {asset.is_enabled ? 'ACTIVE' : 'INACTIVE'}
                  </div>
                </div>
                <div className="bg-black/40 rounded-lg p-2">
                  <div className="text-xs text-gray-400">Display Order</div>
                  <div className="text-sm font-bold text-white">#{asset.display_order}</div>
                </div>
                <div className="bg-black/40 rounded-lg p-2">
                  <div className="text-xs text-gray-400">Featured</div>
                  <div className={`text-sm font-bold ${asset.is_featured ? 'text-yellow-400' : 'text-gray-600'}`}>
                    {asset.is_featured ? 'YES' : 'NO'}
                  </div>
                </div>
                <div className="bg-black/40 rounded-lg p-2">
                  <div className="text-xs text-gray-400">Binance</div>
                  <div className="text-sm font-bold text-cyan-400">{asset.binance_symbol}</div>
                </div>
              </div>
            </div>

            <div className="mt-3">
              <Link
                to={`/admin?asset=${asset.symbol}`}
                className="block w-full py-2 bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 rounded-lg font-bold text-center hover:bg-cyan-500/20 transition-all"
              >
                <TrendingUp className="w-4 h-4 inline mr-2" />
                VIEW {asset.symbol} CONTROLS
              </Link>
            </div>
          </motion.div>
        ))}
      </div>

      {assets.length === 0 && (
        <div className="text-center py-12">
          <p className="text-gray-500 mb-4">No assets configured yet</p>
          <button
            onClick={() => setShowAddForm(true)}
            className="px-6 py-3 bg-cyan-500/20 border border-cyan-500/50 text-cyan-400 rounded-lg font-bold hover:bg-cyan-500/30 transition-all"
          >
            <Plus className="w-4 h-4 inline mr-2" />
            ADD YOUR FIRST ASSET
          </button>
        </div>
      )}
    </div>
  );
};
