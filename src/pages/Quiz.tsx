import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { db } from '../firebase';
import { collection, getDocs, addDoc, doc, getDoc, query, where, orderBy, limit } from 'firebase/firestore';
import { Question, Topic, QuizSession, QuizAnswer } from '../types';
import { useAuth } from '../hooks/useAuth';
import { Timer, CheckCircle2, XCircle, ChevronRight, Trophy, AlertCircle, Clock, ArrowLeft, Lock, Crown, Book, History, Share2 } from 'lucide-react';
import confetti from 'canvas-confetti';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { differenceInHours, addHours, formatDistanceToNow } from 'date-fns';

export default function Quiz() {
  const { topicId } = useParams<{ topicId: string }>();
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  
  const [topic, setTopic] = useState<Topic | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [timeLeft, setTimeLeft] = useState(30);
  const [score, setScore] = useState(0);
  const [answers, setAnswers] = useState<QuizAnswer[]>([]);
  const [isFinished, setIsFinished] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cooldownEnd, setCooldownEnd] = useState<Date | null>(null);
  
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      if (!topicId || !user) return;
      
      try {
        const topicDoc = await getDoc(doc(db, 'topics', topicId));
        if (!topicDoc.exists()) {
          setError('Topic not found');
          setLoading(false);
          return;
        }
        
        const topicData = { id: topicDoc.id, ...topicDoc.data() } as Topic;
        setTopic(topicData);

        // Check for 48h limit (Cooldown)
        // Simplified query to avoid index requirement: fetch all user sessions and filter in JS
        const sessionsQuery = query(
          collection(db, 'quizSessions'),
          where('studentId', '==', user.uid)
        );
        const sessionsSnapshot = await getDocs(sessionsQuery);
        
        const topicSessions = sessionsSnapshot.docs
          .map(doc => doc.data() as QuizSession)
          .filter(s => s.topicId === topicId)
          .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

        if (topicSessions.length > 0) {
          const lastSession = topicSessions[0];
          const lastAttemptDate = new Date(lastSession.timestamp);
          const hoursPassed = differenceInHours(new Date(), lastAttemptDate);
          
          if (hoursPassed < 48) {
            setCooldownEnd(addHours(lastAttemptDate, 48));
            setError('COOLDOWN');
            setLoading(false);
            return;
          }
        }

        // Premium Check
        const isPremium = profile?.isPremium || profile?.role === 'admin';
        if (topicData.isPremium && !isPremium) {
          setError('PREMIUM_REQUIRED');
          setLoading(false);
          return;
        }

        const questionsSnapshot = await getDocs(collection(db, 'topics', topicId, 'questions'));
        const questionsData = questionsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Question));
        
        if (questionsData.length === 0) {
          setError('No questions found for this topic. Please contact the administrator.');
          setLoading(false);
          return;
        }

        // Shuffle questions
        setQuestions(questionsData.sort(() => Math.random() - 0.5).slice(0, 20));
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [topicId, user]);

  useEffect(() => {
    if (loading || isFinished || questions.length === 0) return;

    if (timeLeft === 0 && !isAnswered) {
      handleAnswer(-1); // Time's up
    }

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [timeLeft, isAnswered, loading, isFinished, questions.length]);

  const handleAnswer = (optionIndex: number) => {
    if (isAnswered) return;
    
    if (timerRef.current) clearInterval(timerRef.current);
    
    const currentQuestion = questions[currentQuestionIndex];
    const isCorrect = optionIndex === currentQuestion.correctOptionIndex;
    
    setSelectedOption(optionIndex);
    setIsAnswered(true);
    
    const points = isCorrect ? 3 : -1;
    setScore((prev) => prev + points);
    
    setAnswers((prev) => [
      ...prev,
      {
        questionId: currentQuestion.id,
        selectedOption: optionIndex,
        isCorrect
      }
    ]);
  };

  const nextQuestion = () => {
    if (currentQuestionIndex < questions.length - 1) {
      setCurrentQuestionIndex((prev) => prev + 1);
      setSelectedOption(null);
      setIsAnswered(false);
      setTimeLeft(30);
    } else {
      finishQuiz();
    }
  };

  const finishQuiz = async () => {
    setIsFinished(true);
    if (user && topicId) {
      try {
        const session: Omit<QuizSession, 'id'> = {
          studentId: user.uid,
          topicId,
          score,
          totalQuestions: questions.length,
          correctAnswers: answers.filter(a => a.isCorrect).length,
          incorrectAnswers: answers.filter(a => !a.isCorrect).length,
          timestamp: new Date().toISOString(),
          answers
        };
        await addDoc(collection(db, 'quizSessions'), session);
      } catch (err: any) {
        console.error('Error saving quiz session:', err);
        // Even if session saving fails, we want to let the user see their results on the UI
      }
    }
  };

  useEffect(() => {
    if (isFinished && score > 0) {
      confetti({
        particleCount: 150,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#4f46e5', '#10b981', '#f59e0b', '#ef4444']
      });
    }
  }, [isFinished, score]);

  const handleShare = async () => {
    const text = `I just scored ${score} points in the ${topic?.name} quiz on PathoMCQ! 🎓🏆`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'My PathoMCQ Result',
          text: text,
          url: window.location.origin
        });
      } catch (err) {
        console.error('Error sharing:', err);
      }
    } else {
      await navigator.clipboard.writeText(text + ' ' + window.location.origin);
      alert('Result copied to clipboard!');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (error === 'COOLDOWN' && cooldownEnd) {
    return (
      <div className="max-w-md mx-auto py-20 text-center space-y-8 animate-in zoom-in duration-500">
        <div className="bg-indigo-100 w-24 h-24 rounded-full flex items-center justify-center mx-auto ring-8 ring-indigo-50">
          <History className="h-12 w-12 text-primary" />
        </div>
        <div className="space-y-4">
          <h1 className="text-3xl font-bold text-slate-900 font-display italic tracking-tight">Cooldown Active</h1>
          <p className="text-slate-500 font-medium leading-relaxed">
            Students are restricted to one attempt per topic every <span className="text-primary font-bold">48 hours</span> to encourage focused study over rote memorization.
          </p>
          <div className="py-4 px-6 bg-slate-50 rounded-2xl border border-slate-100 inline-block">
             <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 mb-1">Unlocks In</p>
             <p className="text-2xl font-black text-slate-900 font-display">
               {formatDistanceToNow(cooldownEnd, { addSuffix: false })}
             </p>
          </div>
        </div>
        <div className="flex flex-col gap-4">
          <button
            onClick={() => navigate('/dashboard')}
            className="w-full py-4 bg-primary text-white rounded-2xl font-black hover:bg-primary-dark transition-all shadow-xl shadow-indigo-100 flex items-center justify-center gap-2"
          >
            <ArrowLeft className="h-5 w-5" /> Return to Dashboard
          </button>
          <button
            onClick={() => navigate('/performance')}
            className="w-full py-4 bg-white text-slate-600 border border-slate-200 rounded-2xl font-black hover:bg-slate-50 transition-all flex items-center justify-center gap-2"
          >
            Review Past Sessions <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>
    );
  }

  if (error === 'PREMIUM_REQUIRED') {
    return (
      <div className="max-w-md mx-auto py-20 text-center space-y-8 animate-in zoom-in duration-500">
        <div className="bg-orange-100 w-24 h-24 rounded-full flex items-center justify-center mx-auto">
          <Lock className="h-12 w-12 text-secondary" />
        </div>
        <div className="space-y-4">
          <h1 className="text-3xl font-bold text-slate-900 font-display">Premium Topic</h1>
          <p className="text-slate-500 font-medium">
            This topic is exclusive to <span className="text-primary font-bold">Premium</span> members. 
            Upgrade your account to unlock all chapters and high-yield MCQs.
          </p>
        </div>
        <div className="flex flex-col gap-4">
          <button
            onClick={() => navigate('/pricing')}
            className="w-full py-4 bg-primary text-white rounded-2xl font-bold hover:bg-primary-dark transition-all shadow-lg shadow-blue-100 flex items-center justify-center gap-2"
          >
            <Crown className="h-5 w-5" /> Upgrade to Premium
          </button>
          <button
            onClick={() => navigate('/dashboard')}
            className="w-full py-4 bg-slate-100 text-slate-700 rounded-2xl font-bold hover:bg-slate-200 transition-all"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-20 bg-white rounded-3xl border border-slate-100">
        <AlertCircle className="h-16 w-16 text-red-500 mx-auto mb-4" />
        <h2 className="text-2xl font-bold text-slate-900 mb-2 font-display">Error</h2>
        <p className="text-slate-500 mb-8">{error}</p>
        <button onClick={() => navigate('/dashboard')} className="px-6 py-3 bg-primary text-white rounded-xl font-bold">
          Back to Dashboard
        </button>
      </div>
    );
  }

  if (isFinished) {
    const correctCount = answers.filter(a => a.isCorrect).length;
    const incorrectCount = answers.filter(a => !a.isCorrect).length;
    
    return (
      <div className="max-w-2xl mx-auto animate-in zoom-in duration-500">
        <div className="bg-white rounded-3xl p-8 shadow-2xl border border-slate-100 text-center">
          <div className="bg-primary h-24 w-24 rounded-full flex items-center justify-center mx-auto mb-8 shadow-xl shadow-blue-100">
            <Trophy className="h-12 w-12 text-white" />
          </div>
          <h2 className="text-3xl font-bold text-slate-900 mb-2 font-display">Quiz Completed!</h2>
          <p className="text-slate-500 mb-8">Great job mastering {topic?.name}!</p>
          
          <div className="grid grid-cols-3 gap-4 mb-10">
            <div className="bg-slate-50 p-4 rounded-2xl">
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Final Score</p>
              <p className="text-3xl font-bold text-primary font-display">{score}</p>
            </div>
            <div className="bg-green-50 p-4 rounded-2xl">
              <p className="text-xs font-bold text-green-600 uppercase tracking-wider mb-1">Correct</p>
              <p className="text-3xl font-bold text-green-600 font-display">{correctCount}</p>
            </div>
            <div className="bg-red-50 p-4 rounded-2xl">
              <p className="text-xs font-bold text-red-600 uppercase tracking-wider mb-1">Incorrect</p>
              <p className="text-3xl font-bold text-red-600 font-display">{incorrectCount}</p>
            </div>
          </div>

          <div className="space-y-4">
            <button 
              onClick={handleShare}
              className="w-full py-4 bg-emerald-600 text-white rounded-2xl font-bold hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100 flex items-center justify-center gap-2 mb-4"
            >
              <Share2 className="h-5 w-5" /> Share Achievement
            </button>
            <button 
              onClick={() => navigate('/performance')}
              className="w-full py-4 bg-primary text-white rounded-2xl font-bold hover:bg-primary-dark transition-all shadow-lg shadow-blue-100 flex items-center justify-center gap-2"
            >
              View Detailed Performance <ChevronRight className="h-5 w-5" />
            </button>
            <button 
              onClick={() => navigate('/dashboard')}
              className="w-full py-4 bg-slate-100 text-slate-700 rounded-2xl font-bold hover:bg-slate-200 transition-all flex items-center justify-center gap-2"
            >
              <ArrowLeft className="h-5 w-5" /> Back to Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentQuestion = questions[currentQuestionIndex];

  return (
    <div className="max-w-3xl mx-auto">
      {/* Quiz Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 font-display tracking-tight">{topic?.name}</h2>
          <p className="text-sm font-medium text-slate-500">Question {currentQuestionIndex + 1} of {questions.length}</p>
        </div>
        <div className={cn(
          "flex items-center gap-3 px-5 py-3 rounded-2xl font-bold transition-all shadow-sm",
          timeLeft <= 10 ? "bg-red-50 text-red-600 animate-pulse" : "bg-white text-slate-700 border border-slate-100"
        )}>
          <Timer className={cn("h-5 w-5", timeLeft <= 10 ? "text-red-600" : "text-primary")} />
          <span className="text-xl tabular-nums">{timeLeft}s</span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="w-full bg-slate-100 h-2 rounded-full mb-10 overflow-hidden">
        <motion.div 
          className="bg-primary h-full"
          initial={{ width: 0 }}
          animate={{ width: `${((currentQuestionIndex + 1) / questions.length) * 100}%` }}
        />
      </div>

      {/* Question Card */}
      <AnimatePresence mode="wait">
        <motion.div
          key={currentQuestionIndex}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          className="space-y-8"
        >
          <div className="mcq-question-card relative overflow-hidden group">
            <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
              <Book className="h-24 w-24" />
            </div>
            <div className="relative z-10">
              <div className="flex items-center gap-3 mb-6">
                <span className="px-3 py-1 bg-indigo-500/20 text-indigo-300 text-xs font-bold rounded-lg border border-indigo-500/30 uppercase tracking-widest">
                  Question {currentQuestionIndex + 1}
                </span>
                {topic?.category && (
                  <span className="px-3 py-1 bg-slate-800 text-slate-400 text-xs font-bold rounded-lg border border-slate-700 uppercase tracking-widest">
                    {topic.category}
                  </span>
                )}
              </div>
              <h3 className="text-2xl md:text-3xl font-bold text-white leading-tight font-display">
                {currentQuestion.text}
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {currentQuestion.options.map((option, index) => {
              const isCorrect = index === currentQuestion.correctOptionIndex;
              const isSelected = selectedOption === index;
              const label = String.fromCharCode(65 + index); // A, B, C, D
              
              let buttonClass = "w-full text-left p-6 rounded-2xl border-2 transition-all flex items-center gap-5 group relative";
              
              if (!isAnswered) {
                buttonClass += " border-slate-200 bg-white hover:border-primary hover:bg-indigo-50 hover:shadow-xl hover:shadow-indigo-500/10";
              } else {
                if (isCorrect) {
                  buttonClass += " border-emerald-500 bg-emerald-50 text-emerald-900 ring-4 ring-emerald-500/10";
                } else if (isSelected) {
                  buttonClass += " border-rose-500 bg-rose-50 text-rose-900 ring-4 ring-rose-500/10";
                } else {
                  buttonClass += " border-slate-100 bg-slate-50 opacity-60 grayscale-[0.5]";
                }
              }

              return (
                <motion.button
                  key={index}
                  whileHover={!isAnswered ? { x: 8 } : {}}
                  disabled={isAnswered}
                  onClick={() => handleAnswer(index)}
                  className={buttonClass}
                >
                  <div className={cn(
                    "flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center font-bold text-lg transition-colors border-2",
                    !isAnswered 
                      ? "bg-slate-100 border-slate-200 text-slate-500 group-hover:bg-primary group-hover:border-primary group-hover:text-white" 
                      : isCorrect 
                        ? "bg-emerald-500 border-emerald-500 text-white" 
                        : isSelected 
                          ? "bg-rose-500 border-rose-500 text-white" 
                          : "bg-slate-200 border-slate-300 text-slate-400"
                  )}>
                    {label}
                  </div>
                  <span className="font-semibold text-lg flex-grow leading-snug">{option}</span>
                  <div className="flex-shrink-0">
                    {isAnswered && isCorrect && <CheckCircle2 className="h-7 w-7 text-emerald-600 scale-110" />}
                    {isAnswered && isSelected && !isCorrect && <XCircle className="h-7 w-7 text-rose-600 scale-110" />}
                  </div>
                </motion.button>
              );
            })}
          </div>

          {isAnswered && (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn(
                "p-8 rounded-3xl border-2 overflow-hidden relative",
                selectedOption === currentQuestion.correctOptionIndex 
                  ? "bg-emerald-50 border-emerald-100" 
                  : "bg-rose-50 border-rose-100"
              )}
            >
              <div className="flex items-start gap-5 relative z-10">
                <div className={cn(
                  "p-3 rounded-2xl shadow-sm",
                  selectedOption === currentQuestion.correctOptionIndex ? "bg-emerald-500 text-white" : "bg-rose-500 text-white"
                )}>
                  {selectedOption === currentQuestion.correctOptionIndex ? <CheckCircle2 className="h-6 w-6" /> : <XCircle className="h-6 w-6" />}
                </div>
                <div className="space-y-4">
                  <div>
                    <p className={cn(
                      "font-bold text-xl mb-1",
                      selectedOption === currentQuestion.correctOptionIndex ? "text-emerald-900" : "text-rose-900"
                    )}>
                      {selectedOption === currentQuestion.correctOptionIndex ? 'Excellent Work!' : 'Not Quite Right'}
                    </p>
                    <p className="font-medium text-slate-600">
                      {selectedOption === currentQuestion.correctOptionIndex ? '+3 Points added to your score' : '-1 Point deducted'}
                    </p>
                  </div>
                  
                  {currentQuestion.explanation && (
                    <div className="bg-white/50 backdrop-blur-sm p-5 rounded-2xl border border-white/60">
                      <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Explanation</p>
                      <p className="text-slate-700 leading-relaxed font-medium">{currentQuestion.explanation}</p>
                    </div>
                  )}

                  <button
                    onClick={nextQuestion}
                    className={cn(
                      "w-full py-4 rounded-2xl font-bold flex items-center justify-center gap-2 transition-all shadow-lg active:scale-95 group",
                      selectedOption === currentQuestion.correctOptionIndex 
                        ? "bg-emerald-600 text-white hover:bg-emerald-700 shadow-emerald-200" 
                        : "bg-rose-600 text-white hover:bg-rose-700 shadow-rose-200"
                    )}
                  >
                    {currentQuestionIndex === questions.length - 1 ? 'Complete Assessment' : 'Next Question'}
                    <ChevronRight className="h-5 w-5 group-hover:translate-x-1 transition-transform" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
