import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { db } from '../firebase';
import { collection, getDocs, addDoc, deleteDoc, doc, getDoc, query, orderBy, updateDoc, writeBatch } from 'firebase/firestore';
import { Question, Topic, AdminAction } from '../types';
import { generateMCQs, GeneratedQuestion } from '../services/geminiService';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { 
  Plus, Trash2, Edit3, BookOpen, ChevronRight, AlertCircle, 
  CheckCircle2, Sparkles, Wand2, ArrowLeft, Save, X, 
  HelpCircle, Check, Info, FileUp, Download, Undo2, Loader2
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { cn } from '../lib/utils';
import { format } from 'date-fns';
import ConfirmModal from '../components/ConfirmModal';
import { useAuth } from '../hooks/useAuth';
import { logAdminAction, undoAction } from '../services/adminService';

export default function AdminQuestions() {
  const { topicId } = useParams<{ topicId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  
  const [topic, setTopic] = useState<Topic | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [isEditing, setIsEditing] = useState<Question | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isBulkAdding, setIsBulkAdding] = useState(false);
  const [isBulkGeneratingOpen, setIsBulkGeneratingOpen] = useState(false);
  const [generateCount, setGenerateCount] = useState(10);
  const [bulkText, setBulkText] = useState('');
  const [lastAction, setLastAction] = useState<AdminAction | null>(null);
  const [showUndo, setShowUndo] = useState(false);
  const [isUndoing, setIsUndoing] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const { user } = useAuth();
  
  const [confirmConfig, setConfirmConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    variant?: 'danger' | 'warning' | 'info';
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });
  
  const [newQuestion, setNewQuestion] = useState<Omit<Question, 'id' | 'createdAt'>>({
    topicId: topicId || '',
    text: '',
    options: ['', '', '', ''],
    correctOptionIndex: 0,
    explanation: '',
    difficulty: 'medium'
  });

  useEffect(() => {
    const fetchData = async () => {
      if (!topicId) return;
      
      const topicDoc = await getDoc(doc(db, 'topics', topicId));
      if (topicDoc.exists()) {
        setTopic({ id: topicDoc.id, ...topicDoc.data() } as Topic);
      }

      const q = query(collection(db, 'topics', topicId, 'questions'), orderBy('createdAt', 'desc'));
      const snapshot = await getDocs(q);
      setQuestions(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Question)));
      setLoading(false);

      // Check if we should open the add modal automatically
      const searchParams = new URLSearchParams(location.search);
      if (searchParams.get('add') === 'true') {
        setIsAdding(true);
      }
    };
    fetchData();
  }, [topicId, location.search]);

  const handleUndo = async () => {
    if (!lastAction) return;
    setIsUndoing(true);
    try {
      const success = await undoAction(lastAction);
      if (success) {
        setSuccess('Action undone successfully!');
        setLastAction(null);
        setShowUndo(false);
        refreshQuestions();
      } else {
        setError('Failed to undo action.');
      }
    } catch (err: any) {
      setError(`Undo failed: ${err.message}`);
    } finally {
      setIsUndoing(false);
    }
  };

  const triggerUndoNotification = (action: AdminAction) => {
    setLastAction(action);
    setShowUndo(true);
    setTimeout(() => {
      setShowUndo(false);
    }, 10000);
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!topicId || !user) return;

    try {
      const questionData = {
        ...newQuestion,
        createdAt: new Date().toISOString()
      };
      const docRef = await addDoc(collection(db, 'topics', topicId, 'questions'), questionData);
      
      // Log action
      const action: Omit<AdminAction, 'id' | 'timestamp'> = {
        type: 'create',
        collection: 'questions',
        targetId: docRef.id,
        targetName: 'Question',
        path: `topics/${topicId}/questions/${docRef.id}`,
        newData: questionData,
        adminId: user.uid
      };
      await logAdminAction(action);
      triggerUndoNotification({ ...action, id: 'temp', timestamp: new Date().toISOString() });
      
      setNewQuestion({
        topicId: topicId,
        text: '',
        options: ['', '', '', ''],
        correctOptionIndex: 0,
        explanation: '',
        difficulty: 'medium'
      });
      setIsAdding(false);
      setSuccess('Question added successfully!');
      refreshQuestions();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleGenerateAI = async () => {
    if (!topic) return;
    setIsGenerating(true);
    setError('');
    try {
      const generated = await generateMCQs(topic.name, 1, 'medium', topic.description);
      if (generated.length > 0) {
        const q = generated[0];
        setNewQuestion({
          topicId: topicId || '',
          text: q.text,
          options: q.options,
          correctOptionIndex: q.correctOptionIndex,
          explanation: q.explanation,
          difficulty: 'medium'
        });
        setIsAdding(true);
        setSuccess('AI generated a new question for you!');
      } else {
        setError('Failed to generate questions. Please try again.');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleBulkGenerateAI = async () => {
    if (!topic || !topicId || !user) return;
    setIsGenerating(true);
    setError('');
    setSuccess('');
    setIsBulkGeneratingOpen(false);
    
    try {
      // We'll generate in batches of 10 to be safer with token limits and timeouts
      const batchSize = 10;
      const totalToGenerate = generateCount;
      const batches = Math.ceil(totalToGenerate / batchSize);
      let totalAdded = 0;

      for (let i = 0; i < batches; i++) {
        const countForThisBatch = Math.min(batchSize, totalToGenerate - (i * batchSize));
        const generated = await generateMCQs(topic.name, countForThisBatch, 'medium', topic.description);
        
        if (generated.length > 0) {
          const batch = writeBatch(db);
          generated.forEach(q => {
            const newDocRef = doc(collection(db, 'topics', topicId, 'questions'));
            batch.set(newDocRef, {
              topicId,
              text: q.text,
              options: q.options,
              correctOptionIndex: q.correctOptionIndex,
              explanation: q.explanation,
              difficulty: 'medium',
              createdAt: new Date().toISOString()
            });
          });
          await batch.commit();
          totalAdded += generated.length;
          setSuccess(`Generating... Added ${totalAdded}/${totalToGenerate} questions.`);
        }
      }
      
      setSuccess(`Successfully generated and added ${totalAdded} AI questions!`);
      refreshQuestions();
    } catch (err: any) {
      setError(`Bulk AI generation failed: ${err.message}`);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleUpdateQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEditing || !topicId || !user) return;
    setError('');
    setSuccess('');

    try {
      const { id, ...updateData } = isEditing;
      const questionRef = doc(db, 'topics', topicId, 'questions', id);
      const questionSnap = await getDoc(questionRef);
      const previousData = questionSnap.data();

      await updateDoc(questionRef, updateData);

      // Log action
      const action: Omit<AdminAction, 'id' | 'timestamp'> = {
        type: 'update',
        collection: 'questions',
        targetId: id,
        targetName: 'Question',
        path: `topics/${topicId}/questions/${id}`,
        previousData: { id, ...previousData },
        newData: { id, ...previousData, ...updateData },
        adminId: user.uid
      };
      await logAdminAction(action);
      triggerUndoNotification({ ...action, id: 'temp', timestamp: new Date().toISOString() });

      setSuccess('Question updated successfully!');
      setIsEditing(null);
      refreshQuestions();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDeleteQuestion = (id: string) => {
    setConfirmConfig({
      isOpen: true,
      title: 'Delete Question',
      message: 'Are you sure you want to delete this question? This action cannot be undone.',
      variant: 'danger',
      onConfirm: async () => {
        if (!topicId || !user) return;
        setLoading(true);
        setError('');
        setSuccess('');
        try {
          const questionRef = doc(db, 'topics', topicId, 'questions', id);
          const questionSnap = await getDoc(questionRef);
          const previousData = questionSnap.data();

          await deleteDoc(questionRef);

          // Log action
          const action: Omit<AdminAction, 'id' | 'timestamp'> = {
            type: 'delete',
            collection: 'questions',
            targetId: id,
            targetName: 'Question',
            path: `topics/${topicId}/questions/${id}`,
            previousData: { id, ...previousData },
            adminId: user.uid
          };
          await logAdminAction(action);
          triggerUndoNotification({ ...action, id: 'temp', timestamp: new Date().toISOString() });

          setSuccess('Question deleted successfully!');
          await refreshQuestions();
        } catch (err: any) {
          handleFirestoreError(err, OperationType.DELETE, `topics/${topicId}/questions/${id}`);
        } finally {
          setLoading(false);
        }
      }
    });
  };

  const handleDeleteAllQuestions = () => {
    setConfirmConfig({
      isOpen: true,
      title: 'Delete All Questions',
      message: 'Are you sure you want to delete ALL questions in this topic? This action cannot be undone.',
      variant: 'danger',
      onConfirm: async () => {
        if (!topicId) return;
        
        setLoading(true);
        setError('');
        setSuccess('');
        try {
          const q = query(collection(db, 'topics', topicId, 'questions'));
          const snapshot = await getDocs(q);
          const deletePromises = snapshot.docs.map(qDoc => 
            deleteDoc(qDoc.ref).catch(err => handleFirestoreError(err, OperationType.DELETE, `topics/${topicId}/questions/${qDoc.id}`))
          );
          await Promise.all(deletePromises);
          
          setSuccess(`Successfully deleted all ${snapshot.docs.length} questions!`);
          await refreshQuestions();
        } catch (err: any) {
          setError(`Failed to delete questions: ${err.message}`);
        } finally {
          setLoading(false);
        }
      }
    });
  };

  const refreshQuestions = async () => {
    if (!topicId) return;
    const q = query(collection(db, 'topics', topicId, 'questions'), orderBy('createdAt', 'desc'));
    const snapshot = await getDocs(q);
    setQuestions(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Question)));
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !topicId) return;

    setIsImporting(true);
    setError('');
    setSuccess('');

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws, { header: 1 }) as any[][];

        // Skip header if it exists (check if first row looks like headers)
        const startRow = (data[0]?.[0]?.toString().toLowerCase().includes('question')) ? 1 : 0;
        const importedQuestions = data.slice(startRow).filter(row => row.length >= 5);

        if (importedQuestions.length === 0) {
          throw new Error('No valid questions found in the Excel sheet.');
        }

        const savePromises = importedQuestions.map(row => {
          const [text, opt1, opt2, opt3, opt4, explanation] = row;
          const options = [
            opt1?.toString() || '',
            opt2?.toString() || '',
            opt3?.toString() || '',
            opt4?.toString() || ''
          ];
          
          // Detect correct answer by looking for '*' prefix or similar markers
          let correctIdx = 0;
          const cleanedOptions = options.map((opt, idx) => {
            if (opt.startsWith('*') || opt.toLowerCase().includes('(correct)')) {
              correctIdx = idx;
              return opt.replace(/^\*/, '').replace(/\(correct\)/i, '').trim();
            }
            return opt.trim();
          });

          return addDoc(collection(db, 'topics', topicId, 'questions'), {
            topicId,
            text: text?.toString() || '',
            options: cleanedOptions,
            correctOptionIndex: correctIdx,
            explanation: explanation?.toString() || '',
            difficulty: 'medium',
            createdAt: new Date().toISOString()
          });
        });

        await Promise.all(savePromises);
        setSuccess(`Successfully imported ${importedQuestions.length} questions!`);
        refreshQuestions();
      } catch (err: any) {
        setError(`Import failed: ${err.message}`);
      } finally {
        setIsImporting(false);
        if (e.target) e.target.value = '';
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleBulkAddManual = async () => {
    if (!bulkText.trim() || !topicId) return;
    
    setIsBulkAdding(false);
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      // Simple parser: split by double newlines for questions
      const questionBlocks = bulkText.split(/\n\s*\n/).filter(block => block.trim());
      
      const savePromises = questionBlocks.map(block => {
        const lines = block.split('\n').map(l => l.trim()).filter(l => l);
        if (lines.length < 5) return null; // Need at least Question + 4 options

        const text = lines[0];
        const optionsRaw = lines.slice(1, 5);
        const explanation = lines[5] || '';

        let correctIdx = 0;
        const options = optionsRaw.map((opt, idx) => {
          // Detect bold markers **text** or __text__ or * prefix
          if ((opt.startsWith('**') && opt.endsWith('**')) || 
              (opt.startsWith('__') && opt.endsWith('__')) ||
              opt.startsWith('*')) {
            correctIdx = idx;
            return opt.replace(/^(\*\*|__|[*])/, '').replace(/(\*\*|__)$/, '').trim();
          }
          return opt;
        });

        return addDoc(collection(db, 'topics', topicId, 'questions'), {
          topicId,
          text,
          options,
          correctOptionIndex: correctIdx,
          explanation,
          difficulty: 'medium',
          createdAt: new Date().toISOString()
        });
      }).filter(p => p !== null);

      await Promise.all(savePromises);
      setSuccess(`Successfully added ${savePromises.length} questions manually!`);
      setBulkText('');
      refreshQuestions();
    } catch (err: any) {
      setError(`Bulk add failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-700 relative bg-blue-50/50 p-4 md:p-8 rounded-[40px] border border-blue-100/50 shadow-sm">
      {/* Undo Notification */}
      {showUndo && lastAction && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[100] bg-slate-900 text-white px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-6 animate-in slide-in-from-bottom duration-300">
          <div className="flex flex-col">
            <span className="text-sm font-bold text-slate-400 uppercase tracking-wider">Action Performed</span>
            <span className="font-medium">
              {lastAction.type === 'delete' ? 'Deleted' : lastAction.type === 'create' ? 'Created' : 'Updated'} {lastAction.targetName}
            </span>
          </div>
          <div className="h-8 w-px bg-slate-700" />
          <button
            onClick={handleUndo}
            disabled={isUndoing}
            className="flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary-dark rounded-xl font-bold transition-all disabled:opacity-50"
          >
            {isUndoing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Undo2 className="h-4 w-4" />
            )}
            Undo
          </button>
          <button 
            onClick={() => setShowUndo(false)}
            className="p-2 hover:bg-slate-800 rounded-lg transition-all"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => navigate('/admin/topics')}
            className="p-3 bg-white border border-slate-200 rounded-2xl hover:bg-slate-50 transition-all text-slate-400 hover:text-primary"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-4xl font-bold text-slate-900 tracking-tighter font-display">{topic?.name}</h1>
            <p className="text-slate-500 font-medium">Manage questions for this topic.</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <label className="cursor-pointer inline-flex items-center gap-2 px-6 py-3 bg-emerald-600 text-white font-bold rounded-xl hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100 disabled:opacity-70">
            <FileUp className="h-5 w-5" />
            {isImporting ? 'Importing...' : 'Import Excel'}
            <input
              type="file"
              accept=".xlsx, .xls"
              className="hidden"
              onChange={handleImportExcel}
              disabled={isImporting}
            />
          </label>
          <button
            onClick={() => setIsBulkGeneratingOpen(true)}
            disabled={isGenerating}
            className="inline-flex items-center gap-2 px-6 py-3 bg-rose-600 text-white font-bold rounded-xl hover:bg-rose-700 transition-all shadow-lg shadow-rose-100 disabled:opacity-70"
          >
            {isGenerating ? (
              <div className="h-5 w-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <Sparkles className="h-5 w-5" />
            )}
            Bulk AI Generate
          </button>
          <button
            onClick={handleGenerateAI}
            disabled={isGenerating}
            className="inline-flex items-center gap-2 px-4 py-3 bg-rose-50 text-rose-600 font-bold rounded-xl hover:bg-rose-100 transition-all shadow-sm disabled:opacity-70"
            title="Generate 1 Question"
          >
            <Wand2 className="h-5 w-5" />
          </button>
          <button
            onClick={() => setIsBulkAdding(true)}
            className="inline-flex items-center gap-2 px-6 py-3 bg-slate-900 text-white font-bold rounded-xl hover:bg-slate-800 transition-all shadow-lg shadow-slate-100"
          >
            <Edit3 className="h-5 w-5" />
            Bulk Add (Manual)
          </button>
          <button
            onClick={handleDeleteAllQuestions}
            disabled={questions.length === 0 || loading}
            className="inline-flex items-center gap-2 px-6 py-3 bg-rose-50 text-rose-600 font-bold rounded-xl hover:bg-rose-100 transition-all shadow-sm disabled:opacity-50"
          >
            <Trash2 className="h-5 w-5" />
            Delete All MCQs
          </button>
          <button
            onClick={() => setIsAdding(true)}
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-white font-bold rounded-xl hover:bg-primary-dark transition-all shadow-lg shadow-indigo-100"
          >
            <Plus className="h-5 w-5" />
            Add Question
          </button>
        </div>
      </div>

      {/* Messages */}
      {error && (
        <div className="p-4 bg-rose-50 border border-rose-100 text-rose-600 rounded-2xl flex items-center gap-3 font-medium">
          <AlertCircle className="h-5 w-5" /> {error}
        </div>
      )}
      {success && (
        <div className="p-4 bg-emerald-50 border border-emerald-100 text-emerald-600 rounded-2xl flex items-center gap-3 font-medium">
          <CheckCircle2 className="h-5 w-5" /> {success}
        </div>
      )}

      {/* Excel Info */}
      <div className="p-4 bg-indigo-50 border border-indigo-100 text-indigo-700 rounded-2xl flex items-start gap-3 text-sm">
        <Info className="h-5 w-5 shrink-0 mt-0.5" />
        <div>
          <p className="font-bold mb-1">Importing Questions:</p>
          <p className="mb-2">1. Question | 2. Option 1 | 3. Option 2 | 4. Option 3 | 5. Option 4 | 6. Explanation</p>
          <p className="text-xs text-indigo-500 italic">
            * To mark an answer as correct, prefix it with an asterisk (e.g., <span className="font-bold">*Correct Answer</span>) or use **Bold** in Manual Add.
          </p>
        </div>
      </div>

      {/* Bulk AI Generate Modal */}
      {isBulkGeneratingOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-8 max-md w-full shadow-2xl animate-in zoom-in duration-300">
            <div className="flex items-center gap-3 mb-6">
              <div className="bg-rose-100 p-3 rounded-2xl">
                <Sparkles className="h-6 w-6 text-rose-600" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900">Bulk AI Generation</h2>
            </div>
            
            <div className="space-y-6">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">How many questions to generate?</label>
                <div className="flex items-center gap-4">
                  <input
                    type="range"
                    min="5"
                    max="100"
                    step="5"
                    value={generateCount}
                    onChange={(e) => setGenerateCount(parseInt(e.target.value))}
                    className="flex-1 accent-rose-600"
                  />
                  <span className="text-2xl font-black text-rose-600 w-12">{generateCount}</span>
                </div>
                <p className="text-xs text-slate-400 mt-2">Questions will be generated in batches to ensure quality.</p>
              </div>

              <div className="flex gap-4 pt-2">
                <button
                  onClick={() => setIsBulkGeneratingOpen(false)}
                  className="flex-1 py-3 bg-slate-50 text-slate-600 rounded-xl font-bold hover:bg-slate-100 transition-all"
                >
                  Cancel
                </button>
                <button
                  onClick={handleBulkGenerateAI}
                  className="flex-1 py-3 bg-rose-600 text-white rounded-xl font-bold hover:bg-rose-700 transition-all shadow-lg shadow-rose-100"
                >
                  Start Generation
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Add Manual Modal */}
      {isBulkAdding && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl p-8 max-w-3xl w-full shadow-2xl animate-in zoom-in duration-300 my-8">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-slate-900">Bulk Add Questions (Manual)</h2>
              <button onClick={() => setIsBulkAdding(false)} className="p-2 text-slate-400 hover:text-red-600 transition-all">
                <X className="h-6 w-6" />
              </button>
            </div>
            
            <div className="space-y-4">
              <p className="text-sm text-slate-500">
                Paste your questions below. Separate questions with a blank line. 
                Mark the correct answer by starting it with an asterisk (*) or wrapping it in **bold**.
              </p>
              <textarea
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                className="w-full h-96 p-4 border border-slate-200 rounded-2xl font-mono text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                placeholder={`What is the powerhouse of the cell?\n*Mitochondria\nNucleus\nRibosome\nGolgi Body\nExplanation: Mitochondria generates ATP.`}
              />
              <div className="flex gap-4 pt-4">
                <button
                  onClick={() => setIsBulkAdding(false)}
                  className="flex-1 py-3 bg-slate-100 text-slate-700 rounded-xl font-bold hover:bg-slate-200 transition-all"
                >
                  Cancel
                </button>
                <button
                  onClick={handleBulkAddManual}
                  className="flex-1 py-3 bg-primary text-white rounded-xl font-bold hover:bg-primary-dark transition-all shadow-lg shadow-blue-100"
                >
                  Add All Questions
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Question Modal (Google Form Style) */}
      {isAdding && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-blue-50 rounded-2xl max-w-2xl w-full shadow-2xl animate-in zoom-in duration-300 my-8 overflow-hidden border border-slate-200">
            {/* Google Form Style Header */}
            <div className="h-3 bg-primary w-full" />
            
            <div className="p-6 md:p-8 space-y-6">
              <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-3xl font-bold text-slate-900 font-display">Add New Question</h2>
                  <button onClick={() => setIsAdding(false)} className="p-2 text-slate-400 hover:text-red-600 transition-all">
                    <X className="h-6 w-6" />
                  </button>
                </div>
                <p className="text-slate-500 text-sm">Fill in the details below to add a new MCQ to this topic.</p>
              </div>
              
              <form onSubmit={handleAddQuestion} className="space-y-4">
                {/* Question Section */}
                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm focus-within:border-l-4 focus-within:border-l-primary transition-all">
                  <label className="block text-base font-medium text-slate-900 mb-4">Question</label>
                  <textarea
                    required
                    value={newQuestion.text}
                    onChange={(e) => setNewQuestion({ ...newQuestion, text: e.target.value })}
                    className="w-full px-0 py-2 border-b border-slate-200 focus:border-primary outline-none transition-all h-20 resize-none text-lg placeholder:text-slate-300"
                    placeholder="Enter your question here"
                  />
                </div>

                {/* Options Section */}
                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm focus-within:border-l-4 focus-within:border-l-primary transition-all">
                  <label className="block text-base font-medium text-slate-900 mb-6">Options</label>
                  <div className="space-y-6">
                    {newQuestion.options.map((option, idx) => (
                      <div key={idx} className="flex items-center gap-4 group">
                        <button
                          type="button"
                          onClick={() => setNewQuestion({ ...newQuestion, correctOptionIndex: idx })}
                          className={cn(
                            "h-6 w-6 rounded-full border-2 flex items-center justify-center transition-all shrink-0",
                            newQuestion.correctOptionIndex === idx 
                              ? "border-primary bg-primary text-white" 
                              : "border-slate-300 hover:border-primary"
                          )}
                        >
                          {newQuestion.correctOptionIndex === idx && <Check className="h-3 w-3 stroke-[3]" />}
                        </button>
                        <input
                          type="text"
                          required
                          value={option}
                          onChange={(e) => {
                            const newOptions = [...newQuestion.options];
                            newOptions[idx] = e.target.value;
                            setNewQuestion({ ...newQuestion, options: newOptions });
                          }}
                          className="flex-1 px-0 py-1 border-b border-transparent focus:border-slate-200 outline-none transition-all text-slate-700 placeholder:text-slate-300"
                          placeholder={`Option ${idx + 1}`}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="mt-8 pt-4 border-t border-slate-50 flex items-center justify-between">
                    <span className="text-xs font-bold text-primary bg-blue-50 px-3 py-1 rounded-full">
                      Correct Answer: Option {newQuestion.correctOptionIndex + 1}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-400 font-medium italic">Click the circle to mark as correct</span>
                    </div>
                  </div>
                </div>

                {/* Explanation Section */}
                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm focus-within:border-l-4 focus-within:border-l-primary transition-all">
                  <label className="block text-base font-medium text-slate-900 mb-4 flex items-center gap-2">
                    Explanation <span className="text-xs font-normal text-slate-400">(Optional)</span>
                  </label>
                  <textarea
                    value={newQuestion.explanation}
                    onChange={(e) => setNewQuestion({ ...newQuestion, explanation: e.target.value })}
                    className="w-full px-0 py-2 border-b border-slate-200 focus:border-primary outline-none transition-all h-20 resize-none text-slate-600 placeholder:text-slate-300"
                    placeholder="Add feedback or explanation for this question"
                  />
                </div>

                {/* Footer Actions */}
                <div className="flex items-center justify-end gap-4 pt-4">
                  <button
                    type="button"
                    onClick={() => setIsAdding(false)}
                    className="px-6 py-2 text-slate-600 font-medium hover:bg-slate-100 rounded-lg transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-10 py-3 bg-primary text-white rounded-lg font-bold hover:bg-primary-dark transition-all shadow-md flex items-center gap-2"
                  >
                    <Save className="h-5 w-5" /> Save Question
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Edit Question Modal */}
      {isEditing && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#f0ebf8] rounded-2xl max-w-2xl w-full shadow-2xl animate-in zoom-in duration-300 my-8 overflow-hidden border border-slate-200">
            <div className="h-3 bg-indigo-600 w-full" />
            
            <div className="p-6 md:p-8 space-y-6">
              <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-3xl font-normal text-slate-900">Edit Question</h2>
                  <button onClick={() => setIsEditing(null)} className="p-2 text-slate-400 hover:text-red-600 transition-all">
                    <X className="h-6 w-6" />
                  </button>
                </div>
              </div>
              
              <form onSubmit={handleUpdateQuestion} className="space-y-4">
                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm focus-within:border-l-4 focus-within:border-l-indigo-600 transition-all">
                  <label className="block text-base font-medium text-slate-900 mb-4">Question</label>
                  <textarea
                    required
                    value={isEditing.text}
                    onChange={(e) => setIsEditing({ ...isEditing, text: e.target.value })}
                    className="w-full px-0 py-2 border-b border-slate-200 focus:border-indigo-600 outline-none transition-all h-20 resize-none text-lg placeholder:text-slate-300"
                  />
                </div>

                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm focus-within:border-l-4 focus-within:border-l-indigo-600 transition-all">
                  <label className="block text-base font-medium text-slate-900 mb-6">Options</label>
                  <div className="space-y-6">
                    {isEditing.options.map((option, idx) => (
                      <div key={idx} className="flex items-center gap-4 group">
                        <button
                          type="button"
                          onClick={() => setIsEditing({ ...isEditing, correctOptionIndex: idx })}
                          className={cn(
                            "h-6 w-6 rounded-full border-2 flex items-center justify-center transition-all shrink-0",
                            isEditing.correctOptionIndex === idx 
                              ? "border-indigo-600 bg-indigo-600 text-white" 
                              : "border-slate-300 hover:border-indigo-400"
                          )}
                        >
                          {isEditing.correctOptionIndex === idx && <Check className="h-3 w-3 stroke-[3]" />}
                        </button>
                        <input
                          type="text"
                          required
                          value={option}
                          onChange={(e) => {
                            const newOptions = [...isEditing.options];
                            newOptions[idx] = e.target.value;
                            setIsEditing({ ...isEditing, options: newOptions });
                          }}
                          className="flex-1 px-0 py-1 border-b border-transparent focus:border-slate-200 outline-none transition-all text-slate-700"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm focus-within:border-l-4 focus-within:border-l-indigo-600 transition-all">
                  <label className="block text-base font-medium text-slate-900 mb-4">Explanation</label>
                  <textarea
                    value={isEditing.explanation}
                    onChange={(e) => setIsEditing({ ...isEditing, explanation: e.target.value })}
                    className="w-full px-0 py-2 border-b border-slate-200 focus:border-indigo-600 outline-none transition-all h-20 resize-none text-slate-600"
                  />
                </div>

                <div className="flex items-center justify-end gap-4 pt-4">
                  <button
                    type="button"
                    onClick={() => setIsEditing(null)}
                    className="px-6 py-2 text-slate-600 font-medium hover:bg-slate-100 rounded-lg transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-10 py-3 bg-indigo-600 text-white rounded-lg font-bold hover:bg-indigo-700 transition-all shadow-md flex items-center gap-2"
                  >
                    <Save className="h-5 w-5" /> Save Changes
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmConfig.isOpen}
        onClose={() => setConfirmConfig({ ...confirmConfig, isOpen: false })}
        onConfirm={confirmConfig.onConfirm}
        title={confirmConfig.title}
        message={confirmConfig.message}
        variant={confirmConfig.variant}
      />
      <div className="space-y-6">
        {questions.length === 0 ? (
          <div className="text-center py-20 bg-white rounded-3xl border-2 border-dashed border-slate-200">
            <div className="bg-slate-50 h-20 w-20 rounded-full flex items-center justify-center mx-auto mb-4">
              <HelpCircle className="h-10 w-10 text-slate-300" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">No questions yet</h3>
            <p className="text-slate-500 max-w-sm mx-auto">
              Start adding questions manually or use AI to generate some high-yield MCQs.
            </p>
          </div>
        ) : (
          questions.map((q, qIdx) => (
            <div
              key={q.id}
              className="bg-white p-8 rounded-3xl border border-slate-200 hover:border-indigo-500 hover:shadow-xl hover:shadow-indigo-500/5 transition-all duration-300"
            >
              <div className="flex items-start justify-between mb-6">
                <div className="flex items-center gap-3">
                  <span className="h-10 w-10 bg-indigo-600 text-white rounded-xl flex items-center justify-center font-bold text-lg shadow-md shadow-indigo-100">
                    {questions.length - qIdx}
                  </span>
                  <span className="text-xs font-bold text-indigo-500 uppercase tracking-widest bg-indigo-50 px-4 py-1.5 rounded-lg border border-indigo-100">
                    {q.difficulty || 'Medium'} Difficulty
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsEditing(q)}
                    className="p-3 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all"
                    title="Edit MCQ"
                  >
                    <Edit3 className="h-5 w-5" />
                  </button>
                  <button
                    onClick={() => handleDeleteQuestion(q.id)}
                    className="p-3 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all"
                    title="Delete MCQ"
                  >
                    <Trash2 className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <h3 className="text-2xl font-bold text-slate-900 mb-8 leading-tight font-display">{q.text}</h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
                {q.options.map((option, idx) => {
                  const label = String.fromCharCode(65 + idx);
                  const isCorrect = idx === q.correctOptionIndex;
                  return (
                    <div
                      key={idx}
                      className={cn(
                        "p-5 rounded-2xl border-2 flex items-center gap-4 transition-all",
                        isCorrect 
                          ? "border-emerald-500 bg-emerald-50 text-emerald-900 font-bold ring-4 ring-emerald-500/5" 
                          : "border-slate-100 bg-slate-50/50 text-slate-600"
                      )}
                    >
                      <div className={cn(
                        "w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold border-2",
                        isCorrect 
                          ? "bg-emerald-500 border-emerald-500 text-white" 
                          : "bg-white border-slate-200 text-slate-400"
                      )}>
                        {label}
                      </div>
                      <span className="text-lg flex-grow">{option}</span>
                      {isCorrect && <CheckCircle2 className="h-6 w-6 text-emerald-600" />}
                    </div>
                  );
                })}
              </div>

              {q.explanation && (
                <div className="p-6 bg-slate-900 text-slate-300 rounded-2xl border border-slate-800 flex items-start gap-4 shadow-inner">
                  <div className="p-2 bg-indigo-500/20 rounded-lg text-indigo-400">
                    <Info className="h-5 w-5" />
                  </div>
                  <p className="text-base leading-relaxed">
                    <span className="font-bold text-white block mb-1">Concept Reinforcement:</span> {q.explanation}
                  </p>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
