import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { db } from '../firebase';
import { collection, getDocs, addDoc, doc, getDoc } from 'firebase/firestore';
import { Question, Topic, QuizSession, QuizAnswer } from '../types';
import { useAuth } from '../hooks/useAuth';
import { Timer, CheckCircle2, XCircle, ChevronRight, Trophy, AlertCircle, Clock, ArrowLeft, Lock, Crown } from 'lucide-react';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';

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
  
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      if (!topicId) return;
      
      try {
        const topicDoc = await getDoc(doc(db, 'topics', topicId));
        if (!topicDoc.exists()) {
          setError('Topic not found');
          setLoading(false);
          return;
        }
        
        const topicData = { id: topicDoc.id, ...topicDoc.data() } as Topic;
        setTopic(topicData);

        // Premium Check
        const isPremium = profile?.isPremium || profile?.role === 'admin';
        if (topicData.isPremium && !isPremium) {
          setError('PREMIUM_REQUIRED');
          setLoading(false);
          return;
        }

        const questionsSnapshot = await getDocs(collection(db, 'topics', topicId, 'questions'));
        const questionsData = questionsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Question));
        
        // Shuffle questions
        setQuestions(questionsData.sort(() => Math.random() - 0.5).slice(0, 20));
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [topicId]);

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
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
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
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          className="bg-white rounded-3xl p-8 shadow-xl border border-slate-100"
        >
          <h3 className="text-xl md:text-2xl font-bold text-slate-900 mb-8 leading-snug">
            {currentQuestion.text}
          </h3>

          <div className="space-y-4">
            {currentQuestion.options.map((option, index) => {
              const isCorrect = index === currentQuestion.correctOptionIndex;
              const isSelected = selectedOption === index;
              
              let buttonClass = "w-full text-left p-5 rounded-2xl border-2 transition-all flex items-center justify-between group";
              
              if (!isAnswered) {
                buttonClass += " border-slate-100 hover:border-primary hover:bg-blue-50/50 hover:shadow-md";
              } else {
                if (isCorrect) {
                  buttonClass += " border-green-500 bg-green-50 text-green-700 shadow-sm";
                } else if (isSelected) {
                  buttonClass += " border-red-500 bg-red-50 text-red-700 shadow-sm";
                } else {
                  buttonClass += " border-slate-50 opacity-50";
                }
              }

              return (
                <button
                  key={index}
                  disabled={isAnswered}
                  onClick={() => handleAnswer(index)}
                  className={buttonClass}
                >
                  <span className="font-semibold text-lg">{option}</span>
                  {isAnswered && isCorrect && <CheckCircle2 className="h-6 w-6 text-green-600" />}
                  {isAnswered && isSelected && !isCorrect && <XCircle className="h-6 w-6 text-red-600" />}
                </button>
              );
            })}
          </div>

          {isAnswered && (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-8 p-6 bg-slate-50 rounded-2xl border border-slate-100"
            >
              <div className="flex items-start gap-4">
                <div className={cn(
                  "p-2 rounded-lg",
                  selectedOption === currentQuestion.correctOptionIndex ? "bg-green-100 text-green-600" : "bg-red-100 text-red-600"
                )}>
                  {selectedOption === currentQuestion.correctOptionIndex ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
                </div>
                <div>
                  <p className="font-bold text-slate-900 mb-1">
                    {selectedOption === currentQuestion.correctOptionIndex ? 'Correct! (+3 points)' : 'Incorrect (-1 point)'}
                  </p>
                  {currentQuestion.explanation && (
                    <p className="text-slate-600 text-sm leading-relaxed">{currentQuestion.explanation}</p>
                  )}
                </div>
              </div>
              
              <button
                onClick={nextQuestion}
                className="mt-6 w-full py-4 bg-primary text-white rounded-xl font-bold hover:bg-primary-dark transition-all flex items-center justify-center gap-2 shadow-lg shadow-blue-100"
              >
                {currentQuestionIndex === questions.length - 1 ? 'Finish Quiz' : 'Next Question'}
                <ChevronRight className="h-5 w-5" />
              </button>
            </motion.div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
