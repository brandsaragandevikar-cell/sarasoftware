import { useState, useEffect, useMemo } from 'react';
import { RefreshCw, Save, AlertCircle, Loader2 } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import type { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '../components/DataTable/DataTable';
import { SummaryCards } from '../components/DataTable/SummaryCards';

interface MetalRate {
  id: string;
  material: string;
  purity: string;
  rate: number;
  effective_from: string;
  unit: string;
}

export default function LiveRates() {
  const { token } = useAuthStore();
  const [rates, setRates] = useState<MetalRate[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Track edits locally (allow string for continuous typing)
  const [edits, setEdits] = useState<Record<string, { rate: string | number }>>({});

  const fetchRates = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('http://localhost:3000/api/rates');
      if (!res.ok) throw new Error('Failed to fetch rates');
      const data = await res.json();
      setRates(data.data || data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRates();
  }, []);

  const handleUpdate = async (id: string) => {
    const edit = edits[id];
    if (!edit || edit.rate === undefined || edit.rate === '') {
      alert('Please enter a valid rate.');
      return;
    }
    if (!token) {
      alert('Please enter your Admin Access Token at the top.');
      return;
    }

    try {
      const parsedRate = parseFloat(edit.rate.toString());
      const res = await fetch(`http://localhost:3000/api/admin/rates/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ rate: parsedRate }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Failed to update rate');
      }

      alert('Rate updated successfully!');
      setEdits((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      fetchRates();
    } catch (err: any) {
      alert(`Error updating rate: ${err.message}`);
    }
  };

  const handleUpdateAll = async () => {
    const idsToUpdate = Object.keys(edits).filter(id => edits[id] && edits[id].rate !== undefined && edits[id].rate !== '');
    if (idsToUpdate.length === 0) {
      alert('No rates modified to update.');
      return;
    }
    if (!token) {
      alert('Please enter your Admin Access Token at the top.');
      return;
    }

    try {
      setLoading(true);
      await Promise.all(idsToUpdate.map(async (id) => {
        const edit = edits[id];
        const parsedRate = parseFloat(edit.rate.toString());
        const res = await fetch(`http://localhost:3000/api/admin/rates/${id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({ rate: parsedRate }),
        });
        if (!res.ok) {
          throw new Error(`Failed to update rate for ID ${id}`);
        }
      }));

      alert('All rates updated successfully!');
      setEdits({});
      await fetchRates();
    } catch (err: any) {
      alert(`Error updating rates: ${err.message}`);
      setLoading(false);
    }
  };

  const columns = useMemo<ColumnDef<MetalRate, unknown>[]>(() => [
    {
      accessorKey: 'material',
      header: 'Material / Purity',
      cell: ({ row }) => (
        <div>
          <p className="font-bold text-white text-base tracking-wide">{row.original.material}</p>
          <div className="inline-flex items-center px-2 py-0.5 mt-1 rounded text-xs font-medium bg-white/10 text-gray-300">
            {row.original.purity}
          </div>
        </div>
      ),
    },
    {
      accessorKey: 'rate',
      header: 'Rate / Unit',
      cell: ({ row, table }) => {
        const id = row.original.id;
        const meta = table.options.meta as any;
        const currentEdit = meta?.edits[id]?.rate;
        const displayVal = currentEdit !== undefined ? currentEdit : row.original.rate;

        return (
          <div className="flex items-center space-x-3">
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">₹</span>
              <input 
                type="number"
                value={displayVal}
                onChange={e => meta?.setEdits((prev: any) => ({ ...prev, [id]: { rate: e.target.value } }))}
                className="w-32 bg-[#0a0a0a] border border-white/10 rounded-lg pl-8 pr-3 py-2 text-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition"
              />
            </div>
            <span className="text-gray-400 text-sm">/ {row.original.unit || 'GM'}</span>
          </div>
        );
      },
    },
    {
      accessorKey: 'effective_from',
      header: 'Last Updated',
      cell: ({ row }) => (
        <span className="text-gray-400 text-sm">
          {new Date(row.original.effective_from).toLocaleString()}
        </span>
      ),
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: ({ row, table }) => {
        const id = row.original.id;
        const meta = table.options.meta as any;
        const hasEdit = !!meta?.edits[id];
        return (
          <button
            onClick={() => meta?.handleUpdate(id)}
            disabled={!hasEdit}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
              hasEdit 
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/30'
                : 'bg-white/5 text-gray-500 cursor-not-allowed'
            }`}
          >
            Update Rate
          </button>
        );
      },
    },
  ], []);

  return (
    <div className="max-w-5xl mx-auto pb-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-3xl font-bold text-white mb-2">Live Bullion Rates</h2>
          <p className="text-gray-400">Manage and update active metal rates across the platform.</p>
        </div>
        <div className="flex items-center space-x-3">
          <button 
            onClick={handleUpdateAll}
            disabled={Object.keys(edits).length === 0 || loading}
            className="flex items-center space-x-2 px-4 py-2 bg-indigo-600 text-white rounded-lg border border-transparent hover:bg-indigo-700 transition disabled:opacity-50 disabled:hover:bg-indigo-600"
          >
            <Save className="w-4 h-4" />
            <span>Update All</span>
          </button>
          <button 
            onClick={fetchRates}
            className="flex items-center space-x-2 px-4 py-2 bg-[#1a1a1a] text-white rounded-lg border border-white/10 hover:bg-[#2a2a2a] transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <SummaryCards 
        cards={[
          { label: 'Active Rates', value: rates.length, color: 'text-amber-400' }
        ]} 
      />

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 p-4 rounded-xl mb-8 flex items-start space-x-3 text-red-400">
          <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <p>{error}</p>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
        </div>
      ) : (
        <DataTable 
          data={rates} 
          columns={columns} 
          tableName="LiveRates"
          meta={{ edits, setEdits, handleUpdate }}
          // No onDeleteSelected since we don't delete rates from this UI
        />
      )}
    </div>
  );
}
