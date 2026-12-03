import { useState, useRef } from 'react';
import { UploadCloud, FileType, CheckCircle2, AlertTriangle, Loader2, Download, X } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useNavigate } from 'react-router-dom';
import { API_BASE } from '../utils/api';

export function ProductUploader() {
  const { token } = useAuthStore();
  const navigate = useNavigate();
  const [file, setFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      setFile(e.dataTransfer.files[0]);
      setError(null);
      setResult(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setFile(e.target.files[0]);
      setError(null);
      setResult(null);
    }
  };

  const handleUpload = async () => {
    if (!file) {
      setError('Please select a file first.');
      return;
    }
    if (!token) {
      setError('Please enter your Authorization token.');
      return;
    }

    setIsUploading(true);
    setError(null);
    setResult(null);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch(`${API_BASE}/admin/products/import`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.message || 'Failed to upload file');
      }

      const data = await response.json();
      setResult(data);
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto bg-[#1e1e1e]/80 backdrop-blur-xl border border-white/10 rounded-3xl p-8 shadow-2xl transition-all duration-300 relative mt-12">
      <div className="mb-8">
        <div className="flex justify-between items-start">
          <div>
            <h2 className="text-[20px] font-semibold bg-gradient-to-r from-blue-400 to-indigo-500 bg-clip-text text-transparent">
              Import Products
            </h2>
            <p className="text-gray-400 mt-2">
              Upload your ZIP, Excel (.xlsx) or CSV file to bulk import products and images into the database.
            </p>
          </div>
          <div className="flex items-center space-x-3 ml-4 shrink-0">
            <a
              href="/sample_products.csv"
              download
              className="flex items-center space-x-2 text-sm text-indigo-400 hover:text-indigo-300 bg-indigo-500/10 px-4 py-2 rounded-lg border border-indigo-500/20 transition"
            >
              <Download className="w-4 h-4" />
              <span>Download Sample</span>
            </a>
            <button
              onClick={() => navigate('/products')}
              className="p-2 text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg transition"
              title="Close and return to products"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-6">
        {/* File Dropzone */}
        <div
          className={`relative border-2 border-dashed rounded-2xl p-10 flex flex-col items-center justify-center transition-all cursor-pointer ${
            file ? 'border-indigo-500 bg-indigo-500/5' : 'border-white/20 hover:border-indigo-400 hover:bg-white/5'
          }`}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".csv, .xlsx, .xls, .zip"
            className="hidden"
          />
          
          {file ? (
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 bg-indigo-500/20 rounded-full flex items-center justify-center mb-4">
                <FileType className="w-8 h-8 text-indigo-400" />
              </div>
              <p className="text-lg font-semibold text-gray-200">{file.name}</p>
              <p className="text-sm text-gray-400 mt-1">
                {(file.size / 1024 / 1024).toFixed(2)} MB
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mb-4 group-hover:bg-indigo-500/20 transition-colors">
                <UploadCloud className="w-8 h-8 text-gray-400 group-hover:text-indigo-400" />
              </div>
              <p className="text-lg font-medium text-gray-300">
                Click to browse or drag and drop
              </p>
              <p className="text-sm text-gray-500 mt-1">
                Supports .ZIP (with images), .XLSX, and .CSV files
              </p>
            </div>
          )}
        </div>

        {/* Action Button */}
        <button
          onClick={handleUpload}
          disabled={!file || isUploading || !token}
          className="w-full relative overflow-hidden group bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white font-semibold rounded-xl px-6 py-4 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2 shadow-lg shadow-indigo-500/20"
        >
          {isUploading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Uploading...</span>
            </>
          ) : (
            <span>Upload Products</span>
          )}
        </button>

        {/* Status Messages */}
        {error && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 flex items-start space-x-3">
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div className="text-sm text-red-200">{error}</div>
          </div>
        )}

        {result && (() => {
          const stats = result.data || result;
          return (
            <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-4 flex flex-col space-y-3">
              <div className="flex items-center space-x-3">
                <CheckCircle2 className="w-5 h-5 text-green-400 shrink-0" />
                <div className="font-medium text-green-200">Import Successful!</div>
              </div>
              <div className="grid grid-cols-2 gap-4 mt-2">
                <div className="bg-black/30 rounded-lg p-3">
                  <p className="text-xs text-gray-400 uppercase font-semibold">Total Records</p>
                  <p className="text-xl font-bold text-gray-200 mt-1">{stats.total_records ?? 0}</p>
                </div>
                <div className="bg-black/30 rounded-lg p-3">
                  <p className="text-xs text-gray-400 uppercase font-semibold">Imported</p>
                  <p className="text-xl font-bold text-green-400 mt-1">{stats.success_count ?? 0}</p>
                </div>
                <div className="bg-black/30 rounded-lg p-3 col-span-2">
                  <p className="text-xs text-gray-400 uppercase font-semibold">Errors / Duplicates Skipped</p>
                  <p className="text-xl font-bold text-yellow-400 mt-1">{stats.error_count ?? 0}</p>
                </div>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
