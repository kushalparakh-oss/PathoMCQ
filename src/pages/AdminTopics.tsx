import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { db } from '../firebase';
import { collection, getDocs, addDoc, deleteDoc, doc, query, orderBy, updateDoc, writeBatch, getDoc } from 'firebase/firestore';
import { Topic, TOPIC_CATEGORIES, TopicCategory, CHAPTERS_BY_CATEGORY, AdminAction } from '../types';
import { useAuth } from '../hooks/useAuth';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { Plus, Trash2, Edit3, BookOpen, ChevronRight, AlertCircle, CheckCircle2, Search, Filter, Sparkles, Loader2, Layers, Book, X, Undo2, GraduationCap } from 'lucide-react';
import { cn } from '../lib/utils';
import { generateMCQs } from '../services/geminiService';
import { format } from 'date-fns';
import ConfirmModal from '../components/ConfirmModal';
import { logAdminAction, getLatestAction, undoAction } from '../services/adminService';

export default function AdminTopics() {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([]);
  const [isBulkEditing, setIsBulkEditing] = useState(false);
  const [bulkEditData, setBulkEditData] = useState<{ category?: TopicCategory; description?: string; chapterName?: string }>({});
  const [isRenamingChapter, setIsRenamingChapter] = useState<{ category: TopicCategory; oldName: string } | null>(null);
  const [newChapterName, setNewChapterName] = useState('');
  const [loading, setLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [isEditing, setIsEditing] = useState<Topic | null>(null);
  const [isGeneratingBulk, setIsGeneratingBulk] = useState(false);
  const [isAutoGenerating, setIsAutoGenerating] = useState(false);
  const [autoGenerate, setAutoGenerate] = useState(true);
  const [lastAction, setLastAction] = useState<AdminAction | null>(null);
  const [showUndo, setShowUndo] = useState(false);
  const [isUndoing, setIsUndoing] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({ current: 0, total: 0 });
  const [newTopic, setNewTopic] = useState<{ name: string; description: string; category: TopicCategory; chapterName: string; isCustomChapter: boolean }>({ 
    name: '', 
    description: '', 
    category: 'General Pathology',
    chapterName: CHAPTERS_BY_CATEGORY['General Pathology'][0],
    isCustomChapter: false
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const { user } = useAuth();
  const navigate = useNavigate();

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

  useEffect(() => {
    fetchTopics();
  }, []);

  const fetchTopics = async () => {
    setLoading(true);
    try {
      const q = query(collection(db, 'topics'), orderBy('createdAt', 'desc'));
      const snapshot = await getDocs(q);
      setTopics(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Topic)));
    } catch (err: any) {
      handleFirestoreError(err, OperationType.LIST, 'topics');
    } finally {
      setLoading(false);
    }
  };

  const handleCategoryChange = (category: TopicCategory) => {
    setNewTopic({
      ...newTopic,
      category,
      chapterName: CHAPTERS_BY_CATEGORY[category][0],
      isCustomChapter: false
    });
  };

  const handleUndo = async () => {
    if (!lastAction) return;
    setIsUndoing(true);
    try {
      const success = await undoAction(lastAction);
      if (success) {
        setSuccess('Action undone successfully!');
        setLastAction(null);
        setShowUndo(false);
        fetchTopics();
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
    }, 10000); // Show for 10 seconds
  };

  const handleAddTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!user) return;

    try {
      const topicData = {
        name: newTopic.name,
        description: newTopic.description,
        category: newTopic.category,
        chapterName: newTopic.chapterName,
        createdBy: user.uid,
        createdAt: new Date().toISOString()
      };

      const topicRef = await addDoc(collection(db, 'topics'), topicData);

      // Log action
      const action: Omit<AdminAction, 'id' | 'timestamp'> = {
        type: 'create',
        collection: 'topics',
        targetId: topicRef.id,
        targetName: newTopic.name,
        path: `topics/${topicRef.id}`,
        newData: topicData,
        adminId: user.uid
      };
      await logAdminAction(action);
      triggerUndoNotification({ ...action, id: 'temp', timestamp: new Date().toISOString() });

      if (autoGenerate) {
        setIsAutoGenerating(true);
        setSuccess('Topic created! Generating 20 questions...');
        try {
          const questions = await generateMCQs(newTopic.name, 20, 'medium', newTopic.description);
          const questionsRef = collection(db, 'topics', topicRef.id, 'questions');
          const savePromises = questions.map(q => addDoc(questionsRef, {
            ...q,
            topicId: topicRef.id,
            difficulty: 'medium',
            createdAt: new Date().toISOString()
          }));
          await Promise.all(savePromises);
          setSuccess('Topic created and 20 questions generated successfully!');
        } catch (genErr: any) {
          console.error('Auto-generation failed:', genErr);
          setError('Topic created, but question generation failed. You can generate them manually later.');
        }
      } else {
        setSuccess('Topic added successfully!');
      }

      setNewTopic({ 
        name: '', 
        description: '', 
        category: 'General Pathology',
        chapterName: CHAPTERS_BY_CATEGORY['General Pathology'][0],
        isCustomChapter: false
      });
      setIsAdding(false);
      fetchTopics();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsAutoGenerating(false);
    }
  };

  const handleUpdateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEditing || !user) return;
    setError('');
    setSuccess('');

    try {
      const topicRef = doc(db, 'topics', isEditing.id);
      const topicSnap = await getDoc(topicRef);
      const previousData = topicSnap.data();

      const updateData = {
        name: isEditing.name,
        description: isEditing.description,
        category: isEditing.category,
        chapterName: isEditing.chapterName
      };

      await updateDoc(topicRef, updateData);

      // Log action
      const action: Omit<AdminAction, 'id' | 'timestamp'> = {
        type: 'update',
        collection: 'topics',
        targetId: isEditing.id,
        targetName: isEditing.name,
        path: `topics/${isEditing.id}`,
        previousData,
        newData: { ...previousData, ...updateData },
        adminId: user.uid
      };
      await logAdminAction(action);
      triggerUndoNotification({ ...action, id: 'temp', timestamp: new Date().toISOString() });

      setSuccess('Topic updated successfully!');
      setIsEditing(null);
      fetchTopics();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDeleteTopic = (id: string) => {
    const topicToDelete = topics.find(t => t.id === id);
    if (!topicToDelete) return;

    setConfirmConfig({
      isOpen: true,
      title: 'Delete Topic',
      message: 'Are you sure you want to delete this topic and all its questions? This action cannot be undone.',
      variant: 'danger',
      onConfirm: async () => {
        if (!user) return;
        setLoading(true);
        setError('');
        setSuccess('');
        try {
          // Get data for undo
          const topicRef = doc(db, 'topics', id);
          const topicSnap = await getDoc(topicRef);
          const previousData = topicSnap.data();

          // Delete all questions in this topic first
          const questionsRef = collection(db, 'topics', id, 'questions');
          const questionsSnapshot = await getDocs(questionsRef);
          const deleteQuestionPromises = questionsSnapshot.docs.map(qDoc => 
            deleteDoc(qDoc.ref).catch(err => handleFirestoreError(err, OperationType.DELETE, `topics/${id}/questions/${qDoc.id}`))
          );
          await Promise.all(deleteQuestionPromises);

          // Delete the topic itself
          await deleteDoc(topicRef);

          // Log action
          const action: Omit<AdminAction, 'id' | 'timestamp'> = {
            type: 'delete',
            collection: 'topics',
            targetId: id,
            targetName: topicToDelete.name,
            path: `topics/${id}`,
            previousData: { id, ...previousData },
            adminId: user.uid
          };
          await logAdminAction(action);
          triggerUndoNotification({ ...action, id: 'temp', timestamp: new Date().toISOString() });

          setSuccess('Topic and all its questions deleted successfully!');
          await fetchTopics();
        } catch (err: any) {
          setError(err.message);
          setLoading(false);
        }
      }
    });
  };

  const handleDeleteChapter = (category: TopicCategory, chapterName: string) => {
    setConfirmConfig({
      isOpen: true,
      title: 'Delete Chapter',
      message: `Are you sure you want to delete the entire chapter "${chapterName}" and all its topics and questions? This action cannot be undone.`,
      variant: 'danger',
      onConfirm: async () => {
        setLoading(true);
        setError('');
        setSuccess('');
        
        try {
          const chapterTopics = topics.filter(t => t.category === category && t.chapterName === chapterName);
          
          for (const topic of chapterTopics) {
            // Delete all questions in this topic first
            const questionsRef = collection(db, 'topics', topic.id, 'questions');
            const questionsSnapshot = await getDocs(questionsRef);
            const deleteQuestionPromises = questionsSnapshot.docs.map(qDoc => 
              deleteDoc(qDoc.ref).catch(err => handleFirestoreError(err, OperationType.DELETE, `topics/${topic.id}/questions/${qDoc.id}`))
            );
            await Promise.all(deleteQuestionPromises);
            
            // Delete the topic itself
            await deleteDoc(doc(db, 'topics', topic.id)).catch(err => handleFirestoreError(err, OperationType.DELETE, `topics/${topic.id}`));
          }
          
          setSuccess(`Chapter "${chapterName}" and all its contents deleted successfully!`);
          await fetchTopics();
        } catch (err: any) {
          setError(`Failed to delete chapter: ${err.message}`);
          setLoading(false);
        }
      }
    });
  };

  const handleBulkGenerate = async () => {
    if (topics.length === 0) {
      setError('No topics found to generate questions for.');
      return;
    }
    
    setConfirmConfig({
      isOpen: true,
      title: 'Bulk Generate Questions',
      message: `This will generate 20 medium-level questions for each of the ${topics.length} topics. This may take a few minutes. Continue?`,
      variant: 'info',
      onConfirm: async () => {
        setIsGeneratingBulk(true);
        setBulkProgress({ current: 0, total: topics.length });
        setError('');
        setSuccess('');

        try {
          for (let i = 0; i < topics.length; i++) {
            const topic = topics[i];
            setBulkProgress({ current: i + 1, total: topics.length });
            
            // Generate 20 questions for this topic
            const questions = await generateMCQs(topic.name, 20, 'medium', topic.description);
            
            // Save each question to Firestore
            const questionsRef = collection(db, 'topics', topic.id, 'questions');
            const savePromises = questions.map(q => addDoc(questionsRef, {
              ...q,
              topicId: topic.id,
              difficulty: 'medium',
              createdAt: new Date().toISOString()
            }));
            
            await Promise.all(savePromises);
          }
          setSuccess(`Successfully generated 20 questions for each of the ${topics.length} topics!`);
        } catch (err: any) {
          setError(`Error during bulk generation: ${err.message}`);
        } finally {
          setIsGeneratingBulk(false);
        }
      }
    });
  };

  const [isSeeding, setIsSeeding] = useState(false);
  const [isSeedingQuarterly, setIsSeedingQuarterly] = useState(false);
  const [quarterlyProgress, setQuarterlyProgress] = useState({ current: 0, total: 100 });

  const handleSeedCurriculum = async () => {
    setConfirmConfig({
      isOpen: true,
      title: 'Seed Full Curriculum',
      message: 'This will create one sample topic for each chapter in General Pathology, Hematology, and Systemic Pathology and generate 20 questions for each. Continue?',
      variant: 'info',
      onConfirm: async () => {
        setIsSeeding(true);
        setError('');
        setSuccess('');
        
        try {
          const targetCategories: TopicCategory[] = ['General Pathology', 'Hematology', 'Systemic Pathology', 'General Microbiology'];
          
          for (const category of targetCategories) {
            const chapters = CHAPTERS_BY_CATEGORY[category];
            for (const chapterName of chapters) {
              const topicName = `${chapterName} - Core Concepts`;
              const topicDesc = `A comprehensive overview of essential concepts in ${chapterName}.`;
              
              const topicRef = await addDoc(collection(db, 'topics'), {
                name: topicName,
                description: topicDesc,
                category,
                chapterName,
                createdBy: user?.uid || 'system',
                createdAt: new Date().toISOString()
              });
              
              const questions = await generateMCQs(topicName, 20, 'medium', topicDesc);
              const questionsRef = collection(db, 'topics', topicRef.id, 'questions');
              const savePromises = questions.map(q => addDoc(questionsRef, {
                ...q,
                topicId: topicRef.id,
                difficulty: 'medium',
                createdAt: new Date().toISOString()
              }));
              await Promise.all(savePromises);
            }
          }
          setSuccess('Sample curriculum seeded successfully with 20 questions per topic!');
          fetchTopics();
        } catch (err: any) {
          setError(`Seeding failed: ${err.message}`);
        } finally {
          setIsSeeding(false);
        }
      }
    });
  };

  const handleSeedQuarterlyTest = async () => {
    setConfirmConfig({
      isOpen: true,
      title: 'Create Quarterly Test',
      message: 'This will create a new Quarterly Test topic and generate 100 related MCQs in batches. This will take a few minutes. Continue?',
      variant: 'info',
      onConfirm: async () => {
        setIsSeedingQuarterly(true);
        setQuarterlyProgress({ current: 0, total: 100 });
        setError('');
        setSuccess('');
        
        try {
          const category: TopicCategory = 'Quarterly Tests';
          const chapterName = 'First Quarterly Test';
          const topicName = 'Pathology Quarterly Comprehensive Exam';
          const topicDesc = 'A comprehensive test covering General Pathology, Hematology and basic Systemic Pathology concepts for the first quarter.';
          
          const topicRef = await addDoc(collection(db, 'topics'), {
            name: topicName,
            description: topicDesc,
            category,
            chapterName,
            createdBy: user?.uid || 'system',
            createdAt: new Date().toISOString(),
            isPremium: true
          });
          
          const totalToGenerate = 100;
          const batchSize = 10;
          let currentAdded = 0;
          
          for (let i = 0; i < totalToGenerate / batchSize; i++) {
            const questions = await generateMCQs(topicName, batchSize, 'medium', topicDesc);
            const questionsRef = collection(db, 'topics', topicRef.id, 'questions');
            const batch = writeBatch(db);
            
            questions.forEach(q => {
              const newDocRef = doc(questionsRef);
              batch.set(newDocRef, {
                ...q,
                topicId: topicRef.id,
                difficulty: 'medium',
                createdAt: new Date().toISOString()
              });
            });
            
            await batch.commit();
            currentAdded += questions.length;
            setQuarterlyProgress({ current: currentAdded, total: totalToGenerate });
            setSuccess(`Step ${i+1}/10: Added ${currentAdded} questions...`);
          }
          
          setSuccess(`Successfully created "${topicName}" and generated 100 questions!`);
          fetchTopics();
        } catch (err: any) {
          setError(`Quarterly test creation failed: ${err.message}`);
        } finally {
          setIsSeedingQuarterly(false);
        }
      }
    });
  };

  const handleBulkDelete = () => {
    if (selectedTopicIds.length === 0 || !user) return;
    setConfirmConfig({
      isOpen: true,
      title: 'Bulk Delete Topics',
      message: `Are you sure you want to delete ${selectedTopicIds.length} selected topics and all their questions?`,
      variant: 'danger',
      onConfirm: async () => {
        setLoading(true);
        try {
          const deletedTopicsData: any[] = [];
          for (const id of selectedTopicIds) {
            const topicRef = doc(db, 'topics', id);
            const topicSnap = await getDoc(topicRef);
            if (topicSnap.exists()) {
              deletedTopicsData.push({ id, ...topicSnap.data() });
            }

            const questionsRef = collection(db, 'topics', id, 'questions');
            const questionsSnapshot = await getDocs(questionsRef);
            const deleteQuestionPromises = questionsSnapshot.docs.map(qDoc => 
              deleteDoc(qDoc.ref).catch(err => handleFirestoreError(err, OperationType.DELETE, `topics/${id}/questions/${qDoc.id}`))
            );
            await Promise.all(deleteQuestionPromises);
            await deleteDoc(topicRef).catch(err => handleFirestoreError(err, OperationType.DELETE, `topics/${id}`));
          }

          // Log action
          const action: Omit<AdminAction, 'id' | 'timestamp'> = {
            type: 'bulk_delete',
            collection: 'topics',
            targetId: 'multiple',
            targetName: `${selectedTopicIds.length} topics`,
            previousData: deletedTopicsData,
            adminId: user.uid
          };
          await logAdminAction(action);
          triggerUndoNotification({ ...action, id: 'temp', timestamp: new Date().toISOString() });

          setSuccess(`Successfully deleted ${selectedTopicIds.length} topics.`);
          setSelectedTopicIds([]);
          await fetchTopics();
        } catch (err: any) {
          setError(`Bulk delete failed: ${err.message}`);
          setLoading(false);
        }
      }
    });
  };

  const handleBulkUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedTopicIds.length === 0) return;

    setLoading(true);
    try {
      const batch = writeBatch(db);
      selectedTopicIds.forEach(id => {
        const topicRef = doc(db, 'topics', id);
        const updateData: any = {};
        if (bulkEditData.category) updateData.category = bulkEditData.category;
        if (bulkEditData.description !== undefined) updateData.description = bulkEditData.description;
        if (bulkEditData.chapterName) updateData.chapterName = bulkEditData.chapterName;
        
        if (Object.keys(updateData).length > 0) {
          batch.update(topicRef, updateData);
        }
      });

      await batch.commit();
      setSuccess(`Successfully updated ${selectedTopicIds.length} topics.`);
      setIsBulkEditing(false);
      setSelectedTopicIds([]);
      setBulkEditData({});
      fetchTopics();
    } catch (err: any) {
      setError(`Bulk update failed: ${err.message}`);
      setLoading(false);
    }
  };

  const handleRenameChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isRenamingChapter || !newChapterName.trim()) return;

    setLoading(true);
    try {
      const chapterTopics = topics.filter(t => t.category === isRenamingChapter.category && t.chapterName === isRenamingChapter.oldName);
      const batch = writeBatch(db);
      
      chapterTopics.forEach(topic => {
        const topicRef = doc(db, 'topics', topic.id);
        batch.update(topicRef, { chapterName: newChapterName.trim() });
      });

      await batch.commit();
      setSuccess(`Successfully renamed chapter to "${newChapterName}" for ${chapterTopics.length} topics.`);
      setIsRenamingChapter(null);
      setNewChapterName('');
      fetchTopics();
    } catch (err: any) {
      setError(`Failed to rename chapter: ${err.message}`);
      setLoading(false);
    }
  };

  const toggleTopicSelection = (id: string) => {
    setSelectedTopicIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  // Group topics by category and then by chapter
  const groupedData = TOPIC_CATEGORIES.reduce((acc, category) => {
    const categoryTopics = topics.filter(t => t.category === category);
    const chapters = CHAPTERS_BY_CATEGORY[category].reduce((chapterAcc, chapterName) => {
      chapterAcc[chapterName] = categoryTopics.filter(t => t.chapterName === chapterName);
      return chapterAcc;
    }, {} as Record<string, Topic[]>);
    
    acc[category] = chapters;
    return acc;
  }, {} as Record<TopicCategory, Record<string, Topic[]>>);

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
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-xl font-bold transition-all disabled:opacity-50"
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
        <div>
          <h1 className="text-4xl font-bold text-slate-900 tracking-tighter font-display">Manage Topics</h1>
          <p className="text-slate-500 font-medium">Create and organize topics for student MCQ sessions.</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-4">
          <button
            onClick={handleSeedQuarterlyTest}
            disabled={isSeedingQuarterly || isSeeding || isGeneratingBulk}
            className="inline-flex items-center gap-2 px-6 py-3 bg-rose-600 text-white font-bold rounded-xl hover:bg-rose-700 transition-all shadow-lg shadow-rose-100 disabled:opacity-50"
          >
            {isSeedingQuarterly ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Generating ({quarterlyProgress.current}/{quarterlyProgress.total})...
              </>
            ) : (
              <>
                <GraduationCap className="h-5 w-5" />
                Create Quarterly Test (100 MCQs)
              </>
            )}
          </button>
          <button
            onClick={handleSeedCurriculum}
            disabled={isSeeding || isGeneratingBulk}
            className="inline-flex items-center gap-2 px-6 py-3 bg-slate-900 text-white font-bold rounded-xl hover:bg-slate-800 transition-all shadow-lg disabled:opacity-50"
          >
            {isSeeding ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Seeding...
              </>
            ) : (
              <>
                <Layers className="h-5 w-5" />
                Seed Full Curriculum
              </>
            )}
          </button>
          <button
            onClick={handleBulkGenerate}
            disabled={isGeneratingBulk || topics.length === 0}
            className="inline-flex items-center gap-2 px-6 py-3 bg-emerald-600 text-white font-bold rounded-xl hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isGeneratingBulk ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Generating ({bulkProgress.current}/{bulkProgress.total})...
              </>
            ) : (
              <>
                <Sparkles className="h-5 w-5" />
                Auto-Generate 20 Questions/Topic
              </>
            )}
          </button>
          <button
            onClick={() => setIsAdding(true)}
            className="inline-flex items-center gap-2 px-6 py-3 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100"
          >
            <Plus className="h-5 w-5" />
            Create New Topic
          </button>
        </div>
      </div>

      {/* Bulk Actions Bar */}
      {selectedTopicIds.length > 0 && (
        <div className="sticky top-4 z-50 bg-white border border-indigo-100 shadow-2xl rounded-2xl p-4 flex items-center justify-between animate-in slide-in-from-top duration-300">
          <div className="flex items-center gap-4">
            <span className="bg-indigo-600 text-white px-4 py-1.5 rounded-full text-sm font-bold shadow-md shadow-indigo-100">
              {selectedTopicIds.length} Topics Selected
            </span>
            <button 
              onClick={() => {
                const allIds = topics.map(t => t.id);
                setSelectedTopicIds(selectedTopicIds.length === allIds.length ? [] : allIds);
              }}
              className="text-indigo-600 hover:text-indigo-800 text-sm font-bold"
            >
              {selectedTopicIds.length === topics.length ? 'Deselect All' : 'Select All Topics'}
            </button>
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => setIsBulkEditing(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-50 text-indigo-700 font-bold rounded-xl hover:bg-indigo-100 transition-all border border-indigo-100"
            >
              <Edit3 className="h-4 w-4" />
              Batch Edit
            </button>
            <button
              onClick={handleBulkDelete}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-rose-50 text-rose-600 font-bold rounded-xl hover:bg-rose-100 transition-all border border-rose-100"
            >
              <Trash2 className="h-4 w-4" />
              Batch Delete
            </button>
          </div>
        </div>
      )}

      {/* Messages */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-100 text-red-600 rounded-2xl flex items-center gap-3 font-medium">
          <AlertCircle className="h-5 w-5" /> {error}
        </div>
      )}
      {success && (
        <div className="p-4 bg-emerald-50 border border-emerald-100 text-emerald-600 rounded-2xl flex items-center gap-3 font-medium">
          <CheckCircle2 className="h-5 w-5" /> {success}
        </div>
      )}

        {/* Add Topic Modal */}
        {isAdding && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-8 max-w-lg w-full shadow-2xl animate-in zoom-in duration-300">
            <h2 className="text-2xl font-bold text-slate-900 mb-6">Create New Topic</h2>
            <form onSubmit={handleAddTopic} className="space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Category</label>
                  <div className="relative">
                    <Layers className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                    <select
                      required
                      value={newTopic.category}
                      onChange={(e) => handleCategoryChange(e.target.value as TopicCategory)}
                      className="w-full pl-10 pr-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all bg-white appearance-none"
                    >
                      {TOPIC_CATEGORIES.map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Chapter</label>
                  <div className="space-y-2">
                    <div className="relative">
                      <Book className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                      {!newTopic.isCustomChapter ? (
                        <select
                          required
                          value={newTopic.chapterName}
                          onChange={(e) => setNewTopic({ ...newTopic, chapterName: e.target.value })}
                          className="w-full pl-10 pr-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all bg-white appearance-none"
                        >
                          {CHAPTERS_BY_CATEGORY[newTopic.category].map(chapter => (
                            <option key={chapter} value={chapter}>{chapter}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          required
                          value={newTopic.chapterName}
                          onChange={(e) => setNewTopic({ ...newTopic, chapterName: e.target.value })}
                          className="w-full pl-10 pr-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                          placeholder="Enter custom chapter name..."
                        />
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setNewTopic({ 
                        ...newTopic, 
                        isCustomChapter: !newTopic.isCustomChapter,
                        chapterName: !newTopic.isCustomChapter ? '' : CHAPTERS_BY_CATEGORY[newTopic.category][0]
                      })}
                      className="text-xs font-bold text-indigo-600 hover:text-indigo-700"
                    >
                      {newTopic.isCustomChapter ? 'Select from list' : 'Add custom chapter'}
                    </button>
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Topic Name</label>
                <input
                  type="text"
                  required
                  value={newTopic.name}
                  onChange={(e) => setNewTopic({ ...newTopic, name: e.target.value })}
                  className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                  placeholder="e.g., Cellular Injury & Adaptation"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Description</label>
                <textarea
                  value={newTopic.description}
                  onChange={(e) => setNewTopic({ ...newTopic, description: e.target.value })}
                  className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all h-24"
                  placeholder="Briefly describe what this topic covers..."
                />
              </div>
              
              <div className="flex items-center gap-3 p-4 bg-indigo-50 rounded-2xl border border-indigo-100">
                <input
                  type="checkbox"
                  id="autoGenerate"
                  checked={autoGenerate}
                  onChange={(e) => setAutoGenerate(e.target.checked)}
                  className="h-5 w-5 text-indigo-600 rounded focus:ring-indigo-500"
                />
                <label htmlFor="autoGenerate" className="text-sm font-bold text-indigo-900 flex items-center gap-2">
                  <Sparkles className="h-4 w-4" /> Auto-generate 20 questions (Medium level)
                </label>
              </div>

              <div className="flex gap-4 pt-4">
                <button
                  type="button"
                  disabled={isAutoGenerating}
                  onClick={() => setIsAdding(false)}
                  className="flex-1 py-3 bg-slate-100 text-slate-700 rounded-xl font-bold hover:bg-slate-200 transition-all disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAutoGenerating}
                  className="flex-1 py-3 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100 flex items-center justify-center gap-2 disabled:opacity-70"
                >
                  {isAutoGenerating ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    'Create Topic'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

        {/* Bulk Edit Modal */}
        {isBulkEditing && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl p-8 max-w-lg w-full shadow-2xl animate-in zoom-in duration-300">
              <h2 className="text-2xl font-bold text-slate-900 mb-2">Bulk Edit Topics</h2>
              <p className="text-slate-500 mb-6 font-medium">Editing {selectedTopicIds.length} selected topics.</p>
              
              <form onSubmit={handleBulkUpdate} className="space-y-6">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">New Category (Optional)</label>
                  <select
                    value={bulkEditData.category || ''}
                    onChange={(e) => setBulkEditData({ ...bulkEditData, category: e.target.value as TopicCategory || undefined })}
                    className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all bg-white"
                  >
                    <option value="">Keep original</option>
                    {TOPIC_CATEGORIES.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">New Chapter Name (Optional)</label>
                  <input
                    type="text"
                    value={bulkEditData.chapterName || ''}
                    onChange={(e) => setBulkEditData({ ...bulkEditData, chapterName: e.target.value || undefined })}
                    className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                    placeholder="Enter new chapter name..."
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">New Description (Optional)</label>
                  <textarea
                    value={bulkEditData.description || ''}
                    onChange={(e) => setBulkEditData({ ...bulkEditData, description: e.target.value || undefined })}
                    className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all h-24"
                    placeholder="Enter new description..."
                  />
                </div>

                <div className="flex gap-4 pt-4">
                  <button
                    type="button"
                    onClick={() => setIsBulkEditing(false)}
                    className="flex-1 py-3 bg-slate-100 text-slate-700 rounded-xl font-bold hover:bg-slate-200 transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100"
                  >
                    Update Topics
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Rename Chapter Modal */}
        {isRenamingChapter && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl p-8 max-w-lg w-full shadow-2xl animate-in zoom-in duration-300">
              <h2 className="text-2xl font-bold text-slate-900 mb-2">Rename Chapter</h2>
              <p className="text-slate-500 mb-6 font-medium">Renaming "{isRenamingChapter.oldName}" in {isRenamingChapter.category}.</p>
              
              <form onSubmit={handleRenameChapter} className="space-y-6">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">New Chapter Name</label>
                  <input
                    type="text"
                    required
                    value={newChapterName}
                    onChange={(e) => setNewChapterName(e.target.value)}
                    className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                    placeholder="Enter new chapter name..."
                  />
                </div>

                <div className="flex gap-4 pt-4">
                  <button
                    type="button"
                    onClick={() => setIsRenamingChapter(null)}
                    className="flex-1 py-3 bg-slate-100 text-slate-700 rounded-xl font-bold hover:bg-slate-200 transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100"
                  >
                    Rename Chapter
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        {/* Edit Topic Modal */}
        {isEditing && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-8 max-w-lg w-full shadow-2xl animate-in zoom-in duration-300">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-slate-900">Edit Topic</h2>
              <button onClick={() => setIsEditing(null)} className="p-2 text-slate-400 hover:text-slate-600">
                <X className="h-6 w-6" />
              </button>
            </div>
            <form onSubmit={handleUpdateTopic} className="space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Category</label>
                  <select
                    required
                    value={isEditing.category}
                    onChange={(e) => setIsEditing({ ...isEditing, category: e.target.value as TopicCategory })}
                    className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all bg-white"
                  >
                    {TOPIC_CATEGORIES.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Chapter</label>
                  <input
                    type="text"
                    required
                    value={isEditing.chapterName}
                    onChange={(e) => setIsEditing({ ...isEditing, chapterName: e.target.value })}
                    className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                    placeholder="Chapter name..."
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Topic Name</label>
                <input
                  type="text"
                  required
                  value={isEditing.name}
                  onChange={(e) => setIsEditing({ ...isEditing, name: e.target.value })}
                  className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Description</label>
                <textarea
                  value={isEditing.description}
                  onChange={(e) => setIsEditing({ ...isEditing, description: e.target.value })}
                  className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all h-24"
                />
              </div>

              <div className="flex gap-4 pt-4">
                <button
                  type="button"
                  onClick={() => setIsEditing(null)}
                  className="flex-1 py-3 bg-slate-100 text-slate-700 rounded-xl font-bold hover:bg-slate-200 transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100"
                >
                  Save Changes
                </button>
              </div>
            </form>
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
      <div className="space-y-16">
        {TOPIC_CATEGORIES.map(category => {
          const chapters = groupedData[category];
          const hasAnyTopics = Object.values(chapters).some(topics => topics.length > 0);
          if (!hasAnyTopics) return null;

          return (
            <div key={category} className="space-y-8">
              <div className="flex items-center gap-3 border-b border-slate-200 pb-4">
                <div className="h-10 w-2 bg-indigo-600 rounded-full"></div>
                <h2 className="text-3xl font-black text-slate-900 tracking-tight">{category}</h2>
              </div>
              
              <div className="space-y-10 pl-4">
                {CHAPTERS_BY_CATEGORY[category].map(chapterName => {
                  const chapterTopics = chapters[chapterName];
                  if (chapterTopics.length === 0) return null;

                  return (
                    <div key={chapterName} className="space-y-6">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-indigo-50 rounded-xl">
                            <BookOpen className="h-6 w-6 text-indigo-600" />
                          </div>
                          <div>
                            <h3 className="text-2xl font-bold text-slate-800 font-display">{chapterName}</h3>
                            <span className="text-[10px] font-black text-indigo-400 uppercase tracking-[0.2em]">
                              {chapterTopics.length} Curated Topics
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              setIsRenamingChapter({ category, oldName: chapterName });
                              setNewChapterName(chapterName);
                            }}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-50 text-indigo-600 text-xs font-bold rounded-xl hover:bg-indigo-100 transition-all border border-indigo-100"
                          >
                            <Edit3 className="h-4 w-4" />
                            Rename
                          </button>
                          <button
                            onClick={() => handleDeleteChapter(category, chapterName)}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-rose-50 text-rose-600 text-xs font-bold rounded-xl hover:bg-rose-100 transition-all border border-rose-100"
                          >
                            <Trash2 className="h-4 w-4" />
                            Delete
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-6">
                        {chapterTopics.map((topic) => (
                          <div
                            key={topic.id}
                            onClick={() => toggleTopicSelection(topic.id)}
                            className={cn(
                              "group bg-white p-6 rounded-3xl border-2 transition-all duration-300 flex flex-col h-full cursor-pointer relative",
                              selectedTopicIds.includes(topic.id) 
                                ? "border-indigo-600 ring-4 ring-indigo-500/10 shadow-2xl" 
                                : "border-slate-100 hover:border-indigo-300 hover:shadow-xl hover:shadow-indigo-500/5 hover:-translate-y-1"
                            )}
                          >
                            {/* Selection Indicator */}
                            <div className={cn(
                              "absolute top-4 right-4 h-6 w-6 rounded-lg border-2 flex items-center justify-center transition-all z-10",
                              selectedTopicIds.includes(topic.id)
                                ? "bg-indigo-600 border-indigo-600 text-white"
                                : "bg-white border-slate-200 group-hover:border-indigo-400"
                            )}>
                              {selectedTopicIds.includes(topic.id) && <CheckCircle2 className="h-4 w-4" />}
                            </div>

                            <div className="flex items-center justify-between mb-4">
                              <div className="bg-indigo-50 p-3 rounded-2xl group-hover:bg-indigo-600 transition-all duration-300">
                                <BookOpen className="h-5 w-5 text-indigo-600 group-hover:text-white" />
                              </div>
                              <div className="flex gap-2 pr-8" onClick={e => e.stopPropagation()}>
                                <button
                                  onClick={() => setIsEditing(topic)}
                                  className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all"
                                  title="Edit Topic"
                                >
                                  <Edit3 className="h-4 w-4" />
                                </button>
                                <button
                                  onClick={() => navigate(`/admin/topics/${topic.id}/questions?add=true`)}
                                  className="p-2 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl transition-all"
                                  title="Quick Add MCQ"
                                >
                                  <Plus className="h-4 w-4" />
                                </button>
                                <button
                                  onClick={() => handleDeleteTopic(topic.id)}
                                  className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all"
                                  title="Remove Topic"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </div>
                            
                            <h3 className="text-lg font-bold text-slate-900 mb-2 line-clamp-2 leading-tight group-hover:text-indigo-600 transition-colors">{topic.name}</h3>
                            <p className="text-slate-500 text-xs line-clamp-3 flex-1 mb-4 leading-relaxed font-medium">
                              {topic.description || 'No detailed description provided for this curricular topic.'}
                            </p>
                            
                            <div className="pt-4 border-t border-slate-50 flex items-center justify-between" onClick={e => e.stopPropagation()}>
                              <Link
                                to={`/admin/topics/${topic.id}/questions`}
                                className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 group/link"
                              >
                                Manage MCQ Bank <ChevronRight className="h-3.5 w-3.5 group-hover:translate-x-1 transition-all" />
                              </Link>
                              <span className="text-[10px] font-black text-slate-300 uppercase tracking-widest bg-slate-50 px-2 py-0.5 rounded-md">
                                {format(new Date(topic.createdAt), 'MMM d')}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {topics.length === 0 && (
          <div className="text-center py-20 bg-white rounded-3xl border-2 border-dashed border-slate-200">
            <div className="bg-slate-50 h-20 w-20 rounded-full flex items-center justify-center mx-auto mb-4">
              <BookOpen className="h-10 w-10 text-slate-300" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">No topics available yet</h3>
            <p className="text-slate-500 max-w-sm mx-auto">
              Start by creating your first pathology topic.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
