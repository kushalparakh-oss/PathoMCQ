import React from 'react';
import { X, AlertTriangle } from 'lucide-react';
import { cn } from '../lib/utils';

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'info';
}

export default function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'danger'
}: ConfirmModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl animate-in zoom-in duration-300">
        <div className="flex items-center justify-between mb-6">
          <div className={cn(
            "p-3 rounded-2xl",
            variant === 'danger' ? "bg-red-50 text-red-600" : 
            variant === 'warning' ? "bg-amber-50 text-amber-600" : 
            "bg-indigo-50 text-indigo-600"
          )}>
            <AlertTriangle className="h-6 w-6" />
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 transition-all">
            <X className="h-6 w-6" />
          </button>
        </div>

        <h3 className="text-2xl font-bold text-slate-900 mb-2">{title}</h3>
        <p className="text-slate-500 mb-8 leading-relaxed">{message}</p>

        <div className="flex gap-4">
          <button
            onClick={onClose}
            className="flex-1 py-3 bg-slate-100 text-slate-700 rounded-xl font-bold hover:bg-slate-200 transition-all"
          >
            {cancelText}
          </button>
          <button
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className={cn(
              "flex-1 py-3 text-white rounded-xl font-bold transition-all shadow-lg",
              variant === 'danger' ? "bg-red-600 hover:bg-red-700 shadow-red-100" : 
              variant === 'warning' ? "bg-amber-500 hover:bg-amber-600 shadow-amber-100" : 
              "bg-indigo-600 hover:bg-indigo-700 shadow-indigo-100"
            )}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
