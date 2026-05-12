import React, { useState, useEffect } from 'react';
import { db, auth } from '../firebase';
import { collection, getDocs, query, where, doc, updateDoc, orderBy } from 'firebase/firestore';
import { UserProfile, QuizSession, Topic } from '../types';
import { 
  CheckCircle, XCircle, User, Mail, Phone, School, 
  MapPin, Globe, Search, Filter, ShieldCheck, ShieldAlert,
  FileText, Download, Award, Target, BookOpen, X, BarChart2,
  TrendingUp, Zap, GraduationCap
} from 'lucide-react';
import { cn } from '../lib/utils';
import { format } from 'date-fns';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

export default function AdminUsers() {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filter, setFilter] = useState<'all' | 'pending' | 'verified'>('pending');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newStudent, setNewStudent] = useState({
    email: '',
    password: '',
    displayName: '',
    mobileNo: '',
    collegeName: '',
    place: '',
    state: ''
  });
  const [addLoading, setAddLoading] = useState(false);
  
  // Report Card State
  const [selectedStudentForReport, setSelectedStudentForReport] = useState<UserProfile | null>(null);
  const [studentSessions, setStudentSessions] = useState<QuizSession[]>([]);
  const [topics, setTopics] = useState<Record<string, Topic>>({});
  const [reportLoading, setReportLoading] = useState(false);

  useEffect(() => {
    fetchUsers();
    fetchTopics();
  }, []);

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddLoading(true);
    try {
      const adminToken = await auth.currentUser?.getIdToken();
      const response = await fetch('/api/admin/create-student', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminToken, studentData: newStudent })
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to create student');
      }

      setShowAddModal(false);
      setNewStudent({ email: '', password: '', displayName: '', mobileNo: '', collegeName: '', place: '', state: '' });
      fetchUsers();
    } catch (error: any) {
      alert(error.message);
    } finally {
      setAddLoading(false);
    }
  };

  const fetchTopics = async () => {
    const snapshot = await getDocs(collection(db, 'topics'));
    const topicsMap: Record<string, Topic> = {};
    snapshot.docs.forEach(doc => {
      topicsMap[doc.id] = { id: doc.id, ...doc.data() } as Topic;
    });
    setTopics(topicsMap);
  };

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const q = query(collection(db, 'users'), where('role', '==', 'student'), orderBy('createdAt', 'desc'));
      const snapshot = await getDocs(q);
      const fetchedUsers = snapshot.docs.map(doc => ({ ...doc.data() } as UserProfile));
      setUsers(fetchedUsers);
    } catch (error) {
      console.error("Error fetching users:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (userId: string, status: boolean) => {
    setProcessingId(userId);
    try {
      await updateDoc(doc(db, 'users', userId), {
        isVerified: status
      });
      setUsers(prev => prev.map(u => u.uid === userId ? { ...u, isVerified: status } : u));
    } catch (error) {
      console.error("Error updating verification status:", error);
    } finally {
      setProcessingId(null);
    }
  };

  const openReportCard = async (student: UserProfile) => {
    setSelectedStudentForReport(student);
    setReportLoading(true);
    try {
      const q = query(
        collection(db, 'quizSessions'),
        where('studentId', '==', student.uid),
        orderBy('timestamp', 'desc')
      );
      const snapshot = await getDocs(q);
      setStudentSessions(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as QuizSession)));
    } catch (error) {
      console.error("Error fetching student sessions:", error);
    } finally {
      setReportLoading(false);
    }
  };

  const downloadPDF = async () => {
    const reportElement = document.getElementById('report-card-content');
    if (!reportElement) return;

    try {
      const canvas = await html2canvas(reportElement, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff'
      });
      
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'px',
        format: [canvas.width / 2, canvas.height / 2]
      });
      
      pdf.addImage(imgData, 'PNG', 0, 0, canvas.width / 2, canvas.height / 2);
      pdf.save(`${selectedStudentForReport?.displayName || 'Student'}_Report_Card.pdf`);
    } catch (error) {
      console.error("Error generating PDF:", error);
    }
  };

  const filteredUsers = users.filter(user => {
    const matchesSearch = 
      user.displayName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.collegeName?.toLowerCase().includes(searchTerm.toLowerCase());
    
    if (filter === 'pending') return matchesSearch && !user.isVerified;
    if (filter === 'verified') return matchesSearch && user.isVerified;
    return matchesSearch;
  });

  return (
    <div className="space-y-8 animate-in fade-in duration-700 relative bg-blue-50/50 p-4 md:p-8 rounded-[40px] border border-blue-100/50 shadow-sm">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight font-display">Student Management</h1>
          <p className="text-slate-500 font-medium">Verify registrations and monitor student academic performance.</p>
        </div>
        <div className="flex items-center gap-2">
          <button 
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100"
          >
            <User className="h-5 w-5" />
            Register Student
          </button>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search students..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-primary focus:border-primary outline-none min-w-[240px]"
            />
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-xl w-fit">
        {(['all', 'pending', 'verified'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={cn(
              "px-4 py-2 rounded-lg text-sm font-bold capitalize transition-all",
              filter === f ? "bg-white text-primary shadow-sm" : "text-slate-500 hover:text-slate-700"
            )}
          >
            {f} 
            {f === 'pending' && users.filter(u => !u.isVerified).length > 0 && (
              <span className="ml-2 px-1.5 py-0.5 bg-rose-100 text-rose-600 rounded-full text-[10px]">
                {users.filter(u => !u.isVerified).length}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 bg-white rounded-3xl border border-slate-100 italic text-slate-400">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary mb-4"></div>
            Loading student records...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="text-center py-20 bg-white rounded-3xl border-2 border-dashed border-slate-100">
            <ShieldCheck className="h-12 w-12 text-slate-200 mx-auto mb-4" />
            <h3 className="text-xl font-bold text-slate-900 mb-2">No students found</h3>
            <p className="text-slate-500 font-medium">All clear! No pending verifications or matching records.</p>
          </div>
        ) : (
          filteredUsers.map((user) => (
            <div key={user.uid} className="bg-white rounded-3xl border border-slate-100 p-6 flex flex-col md:flex-row gap-6 shadow-sm hover:shadow-md transition-all">
              <div className="flex-1 space-y-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-4">
                    <div className="h-14 w-14 bg-indigo-50 rounded-2xl flex items-center justify-center text-primary">
                      {user.photoURL ? (
                        <img src={user.photoURL} alt="" className="h-full w-full rounded-2xl object-cover" />
                      ) : (
                        <User className="h-7 w-7" />
                      )}
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-slate-900 leading-tight">{user.displayName || 'Unnamed Student'}</h3>
                      <div className="flex items-center gap-2 text-slate-500 text-sm mt-1">
                        <Mail className="h-3.5 w-3.5" />
                        {user.email}
                      </div>
                    </div>
                  </div>
                  <div className={cn(
                    "px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider",
                    user.isVerified ? "bg-emerald-50 text-emerald-600 border border-emerald-100" : "bg-rose-50 text-rose-600 border border-rose-100"
                  )}>
                    {user.isVerified ? "Verified" : "Pending Verification"}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-50">
                  <div className="flex items-center gap-3 text-slate-600">
                    <Phone className="h-4 w-4 text-slate-400" />
                    <span className="text-sm font-medium">{user.mobileNo || 'N/A'}</span>
                  </div>
                  <div className="flex items-center gap-3 text-slate-600">
                    <School className="h-4 w-4 text-slate-400" />
                    <span className="text-sm font-medium">{user.collegeName || 'N/A'}</span>
                  </div>
                  <div className="flex items-center gap-3 text-slate-600">
                    <MapPin className="h-4 w-4 text-slate-400" />
                    <span className="text-sm font-medium">{user.place || 'N/A'}</span>
                  </div>
                  <div className="flex items-center gap-3 text-slate-600">
                    <Globe className="h-4 w-4 text-slate-400" />
                    <span className="text-sm font-medium">{user.state || 'N/A'}</span>
                  </div>
                </div>
              </div>

              <div className="flex md:flex-col justify-end gap-2 shrink-0 md:border-l md:pl-6 border-slate-100 min-w-[180px]">
                {!user.isVerified ? (
                  <button
                    onClick={() => handleVerify(user.uid, true)}
                    disabled={processingId === user.uid}
                    className="flex-1 md:flex-none inline-flex items-center justify-center gap-2 px-6 py-3 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 transition-all disabled:opacity-50"
                  >
                    {processingId === user.uid ? <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <ShieldCheck className="h-5 w-5" />}
                    Verify Student
                  </button>
                ) : (
                  <button
                    onClick={() => openReportCard(user)}
                    className="flex-1 md:flex-none inline-flex items-center justify-center gap-2 px-6 py-3 bg-primary text-white rounded-xl font-bold hover:bg-primary-dark transition-all"
                  >
                    <FileText className="h-5 w-5" />
                    Report Card
                  </button>
                )}
                
                {user.isVerified && (
                  <button
                    onClick={() => handleVerify(user.uid, false)}
                    disabled={processingId === user.uid}
                    className="flex-1 md:flex-none inline-flex items-center justify-center gap-2 px-6 py-3 bg-slate-100 text-rose-600 rounded-xl font-bold hover:bg-rose-50 transition-all disabled:opacity-50"
                  >
                     {processingId === user.uid ? <div className="h-4 w-4 border-2 border-rose-600 border-t-transparent rounded-full animate-spin" /> : <ShieldAlert className="h-5 w-5" />}
                    Revoke
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Add Student Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-md rounded-[32px] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
            <div className="px-8 py-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <h2 className="text-xl font-black text-slate-900 font-display">New Student Registration</h2>
              <button 
                onClick={() => setShowAddModal(false)}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-lg transition-all"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddStudent} className="p-8 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Full Name</label>
                <input
                  required
                  type="text"
                  placeholder="e.g. John Doe"
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl outline-none focus:ring-2 focus:ring-primary font-medium"
                  value={newStudent.displayName}
                  onChange={e => setNewStudent({...newStudent, displayName: e.target.value})}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Email Address</label>
                <input
                  required
                  type="email"
                  placeholder="student@example.com"
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl outline-none focus:ring-2 focus:ring-primary font-medium"
                  value={newStudent.email}
                  onChange={e => setNewStudent({...newStudent, email: e.target.value})}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Mobile Number</label>
                <input
                  required
                  type="tel"
                  placeholder="e.g. +91 98765 43210"
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl outline-none focus:ring-2 focus:ring-primary font-medium"
                  value={newStudent.mobileNo}
                  onChange={e => setNewStudent({...newStudent, mobileNo: e.target.value})}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">College Name</label>
                <input
                  required
                  type="text"
                  placeholder="e.g. GMC Medical College"
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl outline-none focus:ring-2 focus:ring-primary font-medium"
                  value={newStudent.collegeName}
                  onChange={e => setNewStudent({...newStudent, collegeName: e.target.value})}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Student Password</label>
                <input
                  required
                  type="text"
                  placeholder="Set login password"
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl outline-none focus:ring-2 focus:ring-primary font-medium"
                  value={newStudent.password}
                  onChange={e => setNewStudent({...newStudent, password: e.target.value})}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Place</label>
                  <input
                    type="text"
                    placeholder="City"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl outline-none focus:ring-2 focus:ring-primary font-medium"
                    value={newStudent.place}
                    onChange={e => setNewStudent({...newStudent, place: e.target.value})}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">State</label>
                  <input
                    type="text"
                    placeholder="State"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl outline-none focus:ring-2 focus:ring-primary font-medium"
                    value={newStudent.state}
                    onChange={e => setNewStudent({...newStudent, state: e.target.value})}
                  />
                </div>
              </div>
              <div className="pt-4">
                <button
                  type="submit"
                  disabled={addLoading}
                  className="w-full py-4 bg-primary text-white rounded-2xl font-bold hover:bg-primary-dark transition-all shadow-lg shadow-primary/20 flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {addLoading ? <div className="h-5 w-5 border-2 border-white border-t-transparent rounded-full animate-spin" /> : 'Create Student Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Report Card Modal */}
      {selectedStudentForReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-4xl max-h-[90vh] rounded-[32px] shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-300">
            {/* Modal Header */}
            <div className="px-8 py-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-4">
                <div className="h-12 w-12 bg-primary rounded-2xl flex items-center justify-center text-white">
                  <Award className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-2xl font-black text-slate-900 font-display">Student Performance Report</h2>
                  <p className="text-sm font-medium text-slate-500">Generated for {selectedStudentForReport.displayName}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {!reportLoading && studentSessions.length > 0 && (
                  <button 
                    onClick={downloadPDF}
                    className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100"
                  >
                    <Download className="h-4 w-4" /> Download PDF
                  </button>
                )}
                <button 
                  onClick={() => setSelectedStudentForReport(null)}
                  className="p-2.5 bg-white border border-slate-200 text-slate-400 hover:text-slate-600 rounded-xl transition-all"
                >
                  <X className="h-6 w-6" />
                </button>
              </div>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto p-8 bg-slate-50/30">
              {reportLoading ? (
                <div className="flex flex-col items-center justify-center py-24 italic text-slate-400">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mb-4"></div>
                  Compiling academic records...
                </div>
              ) : studentSessions.length === 0 ? (
                <div className="text-center py-24 bg-white rounded-3xl border-2 border-dashed border-slate-200 max-w-md mx-auto">
                    <BookOpen className="h-16 w-16 text-slate-200 mx-auto mb-4" />
                    <h3 className="text-xl font-bold text-slate-900 mb-2">No academic history</h3>
                    <p className="text-slate-500 font-medium">This student has not completed any quizzes yet.</p>
                </div>
              ) : (
                <div id="report-card-content" className="space-y-8 bg-white p-10 rounded-[32px] shadow-sm border border-slate-100">
                  {/* Student Info Header */}
                  <div className="flex flex-col md:flex-row justify-between gap-8 pb-8 border-b-2 border-slate-50 border-dashed">
                    <div className="space-y-4">
                      <div className="flex items-center gap-4">
                        <div className="h-20 w-20 bg-indigo-50 rounded-3xl flex items-center justify-center text-primary border-4 border-white shadow-sm overflow-hidden">
                           {selectedStudentForReport.photoURL ? (
                             <img src={selectedStudentForReport.photoURL} alt="" className="h-full w-full object-cover" />
                           ) : (
                             <User className="h-10 w-10" />
                           )}
                        </div>
                        <div>
                           <h2 className="text-3xl font-black text-slate-900 font-display leading-none">{selectedStudentForReport.displayName}</h2>
                           <p className="text-slate-500 font-bold mt-1 uppercase tracking-widest text-xs">{selectedStudentForReport.collegeName || 'PathoMCQ Scholar'}</p>
                           <div className="flex items-center gap-4 mt-3">
                              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-400">
                                <Mail className="h-3.5 w-3.5" /> {selectedStudentForReport.email}
                              </span>
                              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-400">
                                <MapPin className="h-3.5 w-3.5" /> {selectedStudentForReport.place}, {selectedStudentForReport.state}
                              </span>
                           </div>
                        </div>
                      </div>
                    </div>
                    <div className="text-left md:text-right">
                       <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1">Report Generated On</p>
                       <p className="text-lg font-bold text-slate-900">{format(new Date(), 'MMMM d, yyyy')}</p>
                       <div className="mt-4 inline-flex items-center gap-2 px-4 py-1.5 bg-primary/5 text-primary rounded-full border border-primary/10">
                          <ShieldCheck className="h-4 w-4" />
                          <span className="text-[10px] font-black uppercase tracking-widest">Verified Account</span>
                       </div>
                    </div>
                  </div>

                  {/* Summary Stats */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                    <StatBox 
                      label="Total Quizzes" 
                      value={studentSessions.length} 
                      icon={<BookOpen className="h-5 w-5 text-indigo-600" />}
                      sublabel="Assessments"
                    />
                    <StatBox 
                      label="Avg. Accuracy" 
                      value={`${Math.round(studentSessions.reduce((acc, s) => acc + (s.correctAnswers / s.totalQuestions), 0) / studentSessions.length * 100)}%`} 
                      icon={<Target className="h-5 w-5 text-emerald-600" />}
                      sublabel="Success Rate"
                    />
                    <StatBox 
                      label="Highest Score" 
                      value={Math.max(...studentSessions.map(s => s.score))} 
                      icon={<Award className="h-5 w-5 text-amber-600" />}
                      sublabel="Top Performance"
                    />
                    <StatBox 
                      label="Avg. Score" 
                      value={Math.round(studentSessions.reduce((acc, s) => acc + s.score, 0) / studentSessions.length)} 
                      icon={<TrendingUp className="h-5 w-5 text-primary" />}
                      sublabel="Points/Session"
                    />
                  </div>

                  {/* Topic-wise Breakdown */}
                  <div className="space-y-6 pt-6">
                    <h3 className="text-xl font-bold text-slate-900 font-display flex items-center gap-2">
                       <BarChart2 className="h-5 w-5 text-primary" />
                       Performance Breakdown by Topic
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-6">
                      {Array.from(new Set(studentSessions.map(s => s.topicId))).map(topicId => {
                         const tSessions = studentSessions.filter(s => s.topicId === topicId);
                         const avgAccuracy = Math.round(tSessions.reduce((acc, s) => acc + (s.correctAnswers / s.totalQuestions), 0) / tSessions.length * 100);
                         const topicName = topics[topicId]?.name || 'Unknown Topic';
                         
                         return (
                           <div key={topicId} className="space-y-2">
                              <div className="flex justify-between items-end">
                                 <p className="text-sm font-bold text-slate-700 max-w-[70%] truncate">{topicName}</p>
                                 <p className="text-xs font-black text-primary">{avgAccuracy}%</p>
                              </div>
                              <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                                 <div 
                                    className={cn(
                                      "h-full rounded-full transition-all duration-1000",
                                      avgAccuracy > 70 ? "bg-emerald-500" : avgAccuracy > 40 ? "bg-amber-500" : "bg-rose-500"
                                    )} 
                                    style={{ width: `${avgAccuracy}%` }}
                                 />
                              </div>
                              <p className="text-[10px] font-bold text-slate-400 flex justify-between">
                                 <span>{tSessions.length} Attempts</span>
                                 <span>Latest: {tSessions[0].score} pts</span>
                              </p>
                           </div>
                         );
                      })}
                    </div>
                  </div>

                  {/* Detailed Performance Log */}
                  <div className="space-y-6 pt-10 mt-10 border-t border-slate-50">
                    <h3 className="text-xl font-bold text-slate-900 font-display flex items-center gap-2">
                       <Zap className="h-5 w-5 text-amber-500" />
                       Detailed Assessment Log
                    </h3>
                    <div className="overflow-hidden border border-slate-100 rounded-2xl">
                       <table className="w-full text-left">
                          <thead className="bg-slate-50 text-[10px] font-black uppercase tracking-widest text-slate-400 border-b border-slate-100">
                             <tr>
                                <th className="px-6 py-4">Topic</th>
                                <th className="px-6 py-4">Date</th>
                                <th className="px-6 py-4 text-right">Score</th>
                                <th className="px-6 py-4 text-right">Accuracy</th>
                             </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-50">
                             {studentSessions.slice(0, 10).map((session, idx) => (
                                <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                                   <td className="px-6 py-4 text-sm font-bold text-slate-700">
                                      {topics[session.topicId]?.name || 'Assessment'}
                                   </td>
                                   <td className="px-6 py-4 text-xs font-medium text-slate-400">
                                      {format(new Date(session.timestamp), 'MMM d, yyyy')}
                                   </td>
                                   <td className="px-6 py-4 text-sm font-black text-slate-900 text-right">
                                      {session.score}
                                   </td>
                                   <td className="px-6 py-4 text-right">
                                      <span className={cn(
                                        "text-[10px] font-black px-2 py-0.5 rounded-md uppercase tracking-widest",
                                        (session.correctAnswers / session.totalQuestions) > 0.8 ? "bg-emerald-50 text-emerald-600" : "bg-slate-50 text-slate-400"
                                      )}>
                                        {Math.round((session.correctAnswers / session.totalQuestions) * 100)}%
                                      </span>
                                   </td>
                                </tr>
                             ))}
                          </tbody>
                       </table>
                       {studentSessions.length > 10 && (
                         <div className="p-4 bg-slate-50 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">
                           Listing latest 10 of {studentSessions.length} total sessions
                         </div>
                       )}
                    </div>
                  </div>

                  {/* Footer Section with Seal */}
                  <div className="pt-16 mt-16 border-t border-slate-100 flex flex-col md:flex-row items-center justify-between gap-12">
                     <div className="flex-1 space-y-4">
                        <div className="flex items-center gap-3">
                           <div className="h-10 w-10 bg-indigo-50 rounded-xl flex items-center justify-center text-primary shadow-sm">
                              <GraduationCap className="h-6 w-6" />
                           </div>
                           <h4 className="text-lg font-black text-slate-900 font-display">PathoMCQ Academic Excellence</h4>
                        </div>
                        <p className="text-xs text-slate-400 font-medium leading-relaxed max-w-sm">
                           This official performance report certifies the student's mastery in selected pathological modules. Academic data is mathematically verified and derived from the PathoMCQ assessment engine.
                        </p>
                        <div className="pt-4 flex items-center gap-8">
                           <div className="space-y-1">
                              <div className="h-px w-32 bg-slate-200"></div>
                              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Authorized Signature</p>
                           </div>
                           <div className="space-y-1">
                              <div className="h-px w-32 bg-slate-200"></div>
                              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Seal of Authenticity</p>
                           </div>
                        </div>
                     </div>
                     
                     <div className="relative">
                        <div className="report-seal h-32 w-32 rounded-full border-4 border-indigo-100 flex items-center justify-center p-2 relative bg-white shadow-xl rotate-12 transition-transform hover:rotate-0">
                           <div className="absolute inset-0 rounded-full border-2 border-dashed border-indigo-200 animate-spin-slow"></div>
                           <div className="bg-indigo-600 h-full w-full rounded-full flex flex-col items-center justify-center text-white p-2 text-center shadow-lg">
                              <ShieldCheck className="h-10 w-10 mb-1" />
                              <span className="text-[8px] font-black uppercase tracking-tight leading-tight">Authentic Academic Record</span>
                           </div>
                        </div>
                     </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatBox({ label, value, icon, sublabel }: { label: string, value: string | number, icon: React.ReactNode, sublabel: string }) {
  return (
    <div className="p-5 rounded-3xl bg-indigo-50 border border-slate-100 space-y-3">
      <div className="flex items-center justify-between">
        <div className="p-2.5 bg-white rounded-xl shadow-sm border border-slate-100 text-primary">
           {icon}
        </div>
      </div>
      <div className="space-y-1">
        <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">{label}</p>
        <p className="text-2xl font-black text-slate-900 font-display leading-tight">{value}</p>
        <p className="text-[10px] font-bold text-slate-400 italic">{sublabel}</p>
      </div>
    </div>
  );
}

