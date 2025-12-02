import { useState, useEffect } from 'react';
import { FormControl, Select, MenuItem, Radio, RadioGroup, FormControlLabel, Tabs, Tab, TextField } from '@mui/material';
import { useAuth } from '../context/AuthContext';
import API, { teacherAPI } from '../services/api';
import Navbar from '../components/Navbar';
import Toast from '../components/Toast';
import WelcomeCard from '../components/WelcomeCard';
import ConfirmDialog from '../components/ConfirmDialog';
import { formatDateTimeWithRelative, formatDuration } from '../utils/dateFormat';
import '../styles/Dashboard.css';

const STORAGE_KEY = 'teacher_dashboard_tab';

const TeacherDashboard = () => {
  const [activeTab, setActiveTab] = useState(() => {
    return localStorage.getItem(STORAGE_KEY) || 'courses';
  });
  const [courses, setCourses] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [enrollmentRequests, setEnrollmentRequests] = useState([]);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  // Action loading states
  const [endingSessionId, setEndingSessionId] = useState(null);
  const [approvingId, setApprovingId] = useState(null);
  const [rejectingId, setRejectingId] = useState(null);
  const [creatingSession, setCreatingSession] = useState(false);

  // Create session form
  const [sessionName, setSessionName] = useState('');
  const [selectedCourse, setSelectedCourse] = useState('');
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [sessionType, setSessionType] = useState('lecture');
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionInstructions, setSessionInstructions] = useState('');
  const [meetingLink, setMeetingLink] = useState('');
  const [quizQuestions, setQuizQuestions] = useState([
    { text: '', options: ['', '', ''], correctIndex: 0 }
  ]);

  // Confirm dialog
  const [confirmDialog, setConfirmDialog] = useState({ isOpen: false });

  // Students modal
  const [showStudentsModal, setShowStudentsModal] = useState(false);
  const [modalStudents, setModalStudents] = useState([]);
  const [modalCourse, setModalCourse] = useState(null);

  // Highlight newly created session
  const [highlightedSessionId, setHighlightedSessionId] = useState(null);

  // Report filters
  const [reportCourseFilter, setReportCourseFilter] = useState('all');
  const [reportSort, setReportSort] = useState('newest');
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [selectedSessionReports, setSelectedSessionReports] = useState([]);
  const [selectedSessionInfo, setSelectedSessionInfo] = useState(null);
  const [sessionReportsLoading, setSessionReportsLoading] = useState(false);

  const { user } = useAuth();

  useEffect(() => {
    loadData();
  }, []);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    localStorage.setItem(STORAGE_KEY, tab);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      await Promise.all([
        loadCourses(),
        loadSessions(),
        loadEnrollmentRequests(),
        loadReports(),
      ]);
    } finally {
      setLoading(false);
    }
  };

  const loadCourses = async () => {
    try {
      const response = await teacherAPI.getCourses();
      setCourses(response.data.courses || []);
    } catch (error) {
      console.error('Error loading courses:', error);
    }
  };

  const loadSessions = async () => {
    try {
      const response = await teacherAPI.getSessions();
      setSessions(response.data.sessions || []);
    } catch (error) {
      console.error('Error loading sessions:', error);
    }
  };

  const loadEnrollmentRequests = async () => {
    try {
      const response = await teacherAPI.getEnrollmentRequests();
      setEnrollmentRequests(response.data.requests || []);
    } catch (error) {
      console.error('Error loading enrollment requests:', error);
    }
  };

  const loadReports = async () => {
    try {
      const response = await teacherAPI.getReports();
      setReports(response.data.reports || []);
    } catch (error) {
      console.error('Error loading reports:', error);
    }
  };

  const handleCreateSession = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    if (!selectedCourse) {
      setFormError('Please select a course');
      return;
    }
    if (!sessionTitle.trim()) {
      setFormError('Please add a session title');
      return;
    }
      if (sessionType === 'quiz') {
        if (!quizQuestions.length) {
          setFormError('Add at least one quiz question');
          return;
        }
        for (let i = 0; i < quizQuestions.length; i += 1) {
          const q = quizQuestions[i];
          if (!q.text.trim()) {
            setFormError(`Question ${i + 1} text is required`);
            return;
          }
          if (
            !q.options ||
            !Array.isArray(q.options) ||
            q.options.length < 3 ||
            q.options.length > 4 ||
            q.options.some((o) => !o.trim())
          ) {
            setFormError('Each question must have 3-4 non-empty options');
            return;
          }
          if (q.correctIndex == null || q.correctIndex < 0 || q.correctIndex >= q.options.length) {
            setFormError(`Question ${i + 1} has invalid correct answer`);
            return;
          }
        }
      }

    setCreatingSession(true);
    try {
      const payload = {
        course_id: selectedCourse,
        session_name: sessionName,
        session_type: sessionType,
        title: sessionTitle,
        instructions: sessionInstructions,
        meeting_link: meetingLink,
      };

      if (sessionType === 'quiz') {
        payload.quiz = {
          questions: quizQuestions.map((q) => ({
            text: q.text,
            options: q.options,
            correct_index: q.correctIndex,
          })),
        };
      }

      const response = await teacherAPI.createSession(payload);
      const newSessionId = response.data?.session?.id || response.data?.session_id;

      setFormSuccess('Session created successfully! Switching to Sessions tab...');
      setSessionName('');
      setSelectedCourse('');
      setSessionTitle('');
      setSessionInstructions('');
      setMeetingLink('');
      setSessionType('lecture');
      setQuizQuestions([{ text: '', options: ['', '', ''], correctIndex: 0 }]);
      await loadSessions();

      // Set highlight and switch to sessions tab
      if (newSessionId) {
        setHighlightedSessionId(newSessionId);
        // Clear highlight after 3 seconds
        setTimeout(() => setHighlightedSessionId(null), 3000);
      }

      setTimeout(() => handleTabChange('sessions'), 800);
    } catch (error) {
      setFormError(error.response?.data?.error || 'Failed to create session');
    } finally {
      setCreatingSession(false);
    }
  };

  const handleEndSession = (sessionId, sessionName) => {
    setConfirmDialog({
      isOpen: true,
      title: 'End Session',
      message: `Are you sure you want to end "${sessionName}"?`,
      description: 'All students currently in this session will be disconnected and their focus data will be saved.',
      type: 'warning',
      onConfirm: async () => {
        setEndingSessionId(sessionId);
        try {
          await teacherAPI.endSession(sessionId);
          showToast('Session ended successfully', 'success');
          loadSessions();
        } catch (error) {
          showToast(error.response?.data?.error || 'Failed to end session', 'error');
        } finally {
          setEndingSessionId(null);
          setConfirmDialog({ isOpen: false });
        }
      },
    });
  };

  const updateQuizQuestion = (index, field, value) => {
    setQuizQuestions((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const updateQuizOption = (qIndex, optIndex, value) => {
    setQuizQuestions((prev) => {
      const updated = [...prev];
      const opts = [...updated[qIndex].options];
      opts[optIndex] = value;
      updated[qIndex] = { ...updated[qIndex], options: opts };
      return updated;
    });
  };

  const addOption = (qIndex) => {
    setQuizQuestions((prev) => {
      const updated = [...prev];
      const opts = [...updated[qIndex].options];
      if (opts.length < 4) {
        opts.push('');
      }
      updated[qIndex] = { ...updated[qIndex], options: opts };
      return updated;
    });
  };

  const addQuizQuestion = () => {
    setQuizQuestions((prev) => [
      ...prev,
      { text: '', options: ['', '', ''], correctIndex: 0 },
    ]);
  };

  const removeQuizQuestion = (idx) => {
    setQuizQuestions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleApproveEnrollment = async (requestId) => {
    setApprovingId(requestId);
    try {
      await teacherAPI.approveEnrollment(requestId);
      showToast('Enrollment approved!', 'success');
      loadEnrollmentRequests();
      loadCourses();
    } catch (error) {
      showToast(error.response?.data?.error || 'Failed to approve', 'error');
    } finally {
      setApprovingId(null);
    }
  };

  const handleRejectEnrollment = (requestId, studentName) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Reject Enrollment',
      message: `Reject ${studentName}'s enrollment request?`,
      description: 'The student will be notified that their request was rejected.',
      type: 'danger',
      onConfirm: async () => {
        setRejectingId(requestId);
        try {
          await teacherAPI.rejectEnrollment(requestId);
          showToast('Enrollment rejected', 'info');
          loadEnrollmentRequests();
        } catch (error) {
          showToast(error.response?.data?.error || 'Failed to reject', 'error');
        } finally {
          setRejectingId(null);
          setConfirmDialog({ isOpen: false });
        }
      },
    });
  };

  const viewStudents = async (courseId) => {
    try {
      const response = await teacherAPI.getCourseStudents(courseId);
      setModalStudents(response.data.students || []);
      setModalCourse(response.data.course);
      setShowStudentsModal(true);
    } catch (error) {
      showToast('Failed to load students', 'error');
    }
  };

  const downloadReport = async (reportId) => {
    try {
      const response = await fetch(`http://localhost:5000/teacher/reports/${reportId}/download`, {
        method: 'GET',
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to download report');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `focus_report_${reportId}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error('Download error:', error);
      showToast('Failed to download report', 'error');
    }
  };

  const downloadCombinedReport = async (sessionId) => {
    try {
      const response = await fetch(`http://localhost:5000/teacher/sessions/${sessionId}/download`, {
        method: 'GET',
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to download combined report');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `session_report_${sessionId}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error('Download error:', error);
      showToast('Failed to download combined report', 'error');
    }
  };

  const openSessionReports = async (session) => {
    const sessionId = session.id || session._id || session.session_id;
    if (!sessionId) {
      showToast('Missing session id for reports.', 'error');
      return;
    }

    setSelectedSessionInfo(session);
    setReportModalOpen(true);
    setSessionReportsLoading(true);
    try {
      const res = await API.get(`/teacher/sessions/${sessionId}/reports`);
      setSelectedSessionReports(res.data.reports || []);
    } catch (err) {
      console.error(err);
      setSelectedSessionReports([]);
      showToast(err.response?.data?.error || 'Failed to load session reports.', 'error');
    } finally {
      setSessionReportsLoading(false);
    }
  };

  const copySessionLink = async (sessionId) => {
    const sessionUrl = `${window.location.origin}/session/${sessionId}`;
    try {
      await navigator.clipboard.writeText(sessionUrl);
      showToast('Session link copied to clipboard!', 'success');
    } catch (err) {
      // Fallback for older browsers
      const textArea = document.createElement('textarea');
      textArea.value = sessionUrl;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      showToast('Session link copied to clipboard!', 'success');
    }
  };

  const showToast = (message, type) => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  // Calculate stats for welcome card
  const getWelcomeStats = () => {
    const activeSessions = sessions.filter(s => s.status === 'active').length;
    const totalStudents = courses.reduce((acc, c) => acc + (c.student_count || 0), 0);
    return [
      { value: courses.length, label: 'Courses' },
      { value: activeSessions, label: 'Active Sessions' },
      { value: totalStudents, label: 'Students' },
    ];
  };

  // Derived data for shortcuts
  const pendingRequestsCount = enrollmentRequests.length;
  const activeSessionsCount = sessions.filter(s => s.status === 'active').length;

  const getFocusClass = (percentage) => {
    if (percentage >= 70) return 'good';
    if (percentage >= 50) return 'medium';
    return 'low';
  };

  // Filter and sort reports
  const getFilteredReports = () => {
    let filtered = [...reports];

    // Filter by course
    if (reportCourseFilter !== 'all') {
      filtered = filtered.filter(r => r.course?.id === reportCourseFilter);
    }

    // Sort
    if (reportSort === 'newest') {
      filtered.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    } else if (reportSort === 'oldest') {
      filtered.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    } else if (reportSort === 'highest') {
      filtered.sort((a, b) => b.focus_percentage - a.focus_percentage);
    } else if (reportSort === 'lowest') {
      filtered.sort((a, b) => a.focus_percentage - b.focus_percentage);
    }

    return filtered;
  };

  return (
    <div className="dashboard">
      <Navbar />
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        description={confirmDialog.description}
        type={confirmDialog.type}
        confirmText="Yes, Confirm"
        onConfirm={confirmDialog.onConfirm}
        onCancel={() => setConfirmDialog({ isOpen: false })}
        loading={endingSessionId !== null || rejectingId !== null}
      />

      <div className="container">
        {/* Welcome Card */}
        <WelcomeCard user={user} stats={getWelcomeStats()} />

        {/* Shortcut Cards */}
        {!loading && (pendingRequestsCount > 0 || activeSessionsCount > 0) && (
          <div className="shortcuts-grid">
            {pendingRequestsCount > 0 && (
              <div
                className="shortcut-card warning"
                onClick={() => handleTabChange('enrollments')}
              >
                <div className="shortcut-icon">
                  <i className="ri-user-add-line"></i>
                </div>
                <div className="shortcut-info">
                  <div className="shortcut-value">{pendingRequestsCount}</div>
                  <div className="shortcut-label">Pending Requests</div>
                </div>
                <i className="ri-arrow-right-line shortcut-arrow"></i>
              </div>
            )}
            {activeSessionsCount > 0 && (
              <div
                className="shortcut-card success"
                onClick={() => handleTabChange('sessions')}
              >
                <div className="shortcut-icon">
                  <i className="ri-broadcast-line"></i>
                </div>
                <div className="shortcut-info">
                  <div className="shortcut-value">{activeSessionsCount}</div>
                  <div className="shortcut-label">Active Sessions</div>
                </div>
                <i className="ri-arrow-right-line shortcut-arrow"></i>
              </div>
            )}
          </div>
        )}

        <div className="section">
          <Tabs
            value={activeTab}
            onChange={(e, val) => handleTabChange(val)}
            variant="scrollable"
            scrollButtons="auto"
            sx={{
              borderBottom: '2px solid var(--border-light)',
              mb: 2,
            }}
          >
            <Tab label="My Courses" value="courses" />
            <Tab label="Sessions" value="sessions" />
            <Tab
              label={(
                <span>
                  Enrollment Requests {pendingRequestsCount > 0 && <span className="tab-badge">{pendingRequestsCount}</span>}
                </span>
              )}
              value="enrollments"
            />
            <Tab label="Create Session" value="create" />
            <Tab label="Reports" value="reports" />
          </Tabs>

          {/* Courses Tab */}
          {activeTab === 'courses' && (
            <div className="tab-content active">
              <h2><i className="ri-book-line"></i> My Courses</h2>
              {loading ? (
                <div className="loading">Loading courses...</div>
              ) : courses.length > 0 ? (
                <div className="courses-grid">
                  {courses.map((course) => (
                    <div key={course.id} className="course-card teacher">
                      <div className="course-code">{course.course_code}</div>
                      <div className="course-name">{course.course_name}</div>
                      <div className="course-info">
                        <span><i className="ri-group-line"></i> {course.student_count} students</span>
                      </div>
                      <button className="btn btn-primary" onClick={() => viewStudents(course.id)}>
                        <i className="ri-user-line"></i> View Students
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-state">
                  <i className="ri-book-open-line"></i>
                  <p>No courses assigned yet. Contact admin to assign courses.</p>
                </div>
              )}
            </div>
          )}

          {/* Sessions Tab */}
          {activeTab === 'sessions' && (
            <div className="tab-content active">
              <h2><i className="ri-calendar-line"></i> My Sessions</h2>
              {loading ? (
                <div className="loading">Loading sessions...</div>
              ) : sessions.length > 0 ? (
                <div className="sessions-list">
                  {sessions.map((session) => (
                    <div
                      key={session.id}
                      className={`session-item ${highlightedSessionId === session.id ? 'highlighted' : ''}`}
                    >
                      <div className="session-info">
                        <div className="session-name">
                          <span className={`session-badge ${session.session_type}`}>
                            {session.session_type === 'quiz' ? 'Quiz' : 'Lecture'}
                          </span>
                          {session.title && (
                            <span className="session-title">{session.title}</span>
                          )}
                        </div>
                        <div className="course-code">
                          {session.course?.course_code} - {session.course?.course_name}
                        </div>
                        {session.instructions && (
                          <div className="session-instructions">{session.instructions}</div>
                        )}
                        {session.meeting_link && (
                          <button
                            className="btn btn-primary btn-sm meeting-link-btn"
                            onClick={() => window.open(session.meeting_link, '_blank')}
                          >
                            <i className="ri-external-link-line"></i> Open Meeting
                          </button>
                        )}
                        {session.session_name && (
                          <div className="session-subtitle">{session.session_name}</div>
                        )}
                        <div className="session-details">
                          <span><i className="ri-calendar-line"></i> {formatDateTimeWithRelative(session.start_time)}</span>
                          {session.status !== 'active' && session.end_time && (
                            <span><i className="ri-check-line"></i> Ended: {formatDateTimeWithRelative(session.end_time)}</span>
                          )}
                        </div>
                        {(session.reports_count || session.report_summary) && (
                          <div className="session-summary-chip">
                            <i className="ri-bar-chart-line"></i>
                            <span>
                              {session.reports_count ?? session.report_summary?.reports_count} Reports
                            </span>
                            {session.report_summary?.avg_focus_percentage != null && (
                              <span>• Avg Focus {session.report_summary.avg_focus_percentage}%</span>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="session-actions">
                        <span className={`session-status status-${session.status}`}>
                          {session.status.toUpperCase()}
                        </span>
                        {session.status === 'active' ? (
                          <>
                            <button
                              className="btn btn-secondary"
                              onClick={() => copySessionLink(session.id)}
                              title="Copy session link to share with students"
                            >
                              <i className="ri-link"></i> Copy Link
                            </button>
                          <button
                            className="btn btn-danger"
                            onClick={() => handleEndSession(session.id, session.session_name)}
                            disabled={endingSessionId === session.id}
                          >
                            {endingSessionId === session.id ? (
                              <><i className="ri-loader-4-line ri-spin"></i> Ending...</>
                            ) : (
                              <><i className="ri-close-circle-line"></i> End Session</>
                            )}
                          </button>
                          </>
                        ) : (
                          <>
                            <button className="btn btn-success" onClick={() => downloadCombinedReport(session.id)}>
                              <i className="ri-download-2-line"></i> Download Report
                            </button>
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => openSessionReports(session)}
                            >
                              <i className="ri-bar-chart-2-line"></i> View Session Reports
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-state">
                  <i className="ri-calendar-line"></i>
                  <p>No sessions created yet. Create your first session!</p>
                </div>
              )}
            </div>
          )}

          {/* Enrollment Requests Tab */}
          {activeTab === 'enrollments' && (
            <div className="tab-content active">
              <h2><i className="ri-user-add-line"></i> Pending Enrollment Requests</h2>
              {loading ? (
                <div className="loading">Loading requests...</div>
              ) : enrollmentRequests.length > 0 ? (
                <div className="enrollment-list">
                  {enrollmentRequests.map((request) => (
                    <div key={request.id} className="enrollment-card">
                      <div className="enrollment-info">
                        <div className="enrollment-student">
                          <i className="ri-user-line"></i> {request.student.name}
                        </div>
                        <div className="enrollment-course">
                          <i className="ri-book-line"></i> {request.course.course_code} - {request.course.course_name}
                        </div>
                        <div className="enrollment-date">
                          <i className="ri-calendar-line"></i> {formatDateTimeWithRelative(request.created_at)}
                        </div>
                      </div>
                      <div className="enrollment-actions">
                        <button
                          className="btn btn-success"
                          onClick={() => handleApproveEnrollment(request.id)}
                          disabled={approvingId === request.id}
                        >
                          {approvingId === request.id ? (
                            <><i className="ri-loader-4-line ri-spin"></i> Approving...</>
                          ) : (
                            <><i className="ri-check-line"></i> Approve</>
                          )}
                        </button>
                        <button
                          className="btn btn-danger"
                          onClick={() => handleRejectEnrollment(request.id, request.student.name)}
                          disabled={rejectingId === request.id}
                        >
                          {rejectingId === request.id ? (
                            <><i className="ri-loader-4-line ri-spin"></i> Rejecting...</>
                          ) : (
                            <><i className="ri-close-line"></i> Reject</>
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-state">
                  <i className="ri-user-add-line"></i>
                  <p>No pending enrollment requests</p>
                </div>
              )}
            </div>
          )}

          {/* Create Session Tab */}
          {activeTab === 'create' && (
            <div className="tab-content active">
              <h2><i className="ri-add-circle-line"></i> Create New Session</h2>

              {formError && <div className="error-message show">{formError}</div>}
              {formSuccess && <div className="success-message show">{formSuccess}</div>}

              <div className="create-session-form">
                <form onSubmit={handleCreateSession}>
                  <div className="form-group">
                    <label htmlFor="courseSelect">Select Course</label>
                    <FormControl variant="outlined" fullWidth size="small">
                      <Select
                        id="courseSelect"
                        value={selectedCourse}
                        onChange={(e) => setSelectedCourse(e.target.value)}
                        displayEmpty
                        inputProps={{ sx: { backgroundColor: 'var(--bg-input)' } }}
                        renderValue={(val) => {
                          if (!val) return 'Select a course';
                          const course = courses.find((c) => c.id === val);
                          return course ? `${course.course_code} - ${course.course_name}` : 'Select a course';
                        }}
                      >
                        <MenuItem value="">
                          <em>Select a course</em>
                        </MenuItem>
                        {courses.map((course) => (
                          <MenuItem key={course.id} value={course.id}>
                            {course.course_code} - {course.course_name}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </div>

                  <div className="form-group">
                    <label htmlFor="sessionType">Session Type</label>
                    <FormControl variant="outlined" fullWidth size="small">
                      <Select
                        id="sessionType"
                        value={sessionType}
                        onChange={(e) => setSessionType(e.target.value)}
                        inputProps={{ sx: { backgroundColor: 'var(--bg-input)' } }}
                      >
                        <MenuItem value="lecture">Lecture</MenuItem>
                        <MenuItem value="quiz">Quiz</MenuItem>
                      </Select>
                    </FormControl>
                  </div>

                  <div className="form-group">
                    <label htmlFor="sessionTitle">Title</label>
                    <TextField
                      variant="outlined"
                      fullWidth
                      size="small"
                      id="sessionTitle"
                      value={sessionTitle}
                      onChange={(e) => setSessionTitle(e.target.value)}
                      required
                      placeholder="e.g., Sorting Algorithms"
                      inputProps={{ sx: { backgroundColor: 'var(--bg-input)' } }}
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="sessionInstructions">Instructions (optional)</label>
                    <TextField
                      variant="outlined"
                      fullWidth
                      size="small"
                      id="sessionInstructions"
                      value={sessionInstructions}
                      onChange={(e) => setSessionInstructions(e.target.value)}
                      placeholder="What should students do during this session?"
                      multiline
                      minRows={2}
                      inputProps={{ sx: { backgroundColor: 'var(--bg-input)' } }}
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="meetingLink">Meeting Link (optional)</label>
                    <TextField
                      variant="outlined"
                      fullWidth
                      size="small"
                      id="meetingLink"
                      value={meetingLink}
                      onChange={(e) => setMeetingLink(e.target.value)}
                      placeholder="https://zoom.us/..."
                      inputProps={{ sx: { backgroundColor: 'var(--bg-input)' } }}
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="sessionName">Session Name (optional)</label>
                    <TextField
                      variant="outlined"
                      fullWidth
                      size="small"
                      id="sessionName"
                      value={sessionName}
                      onChange={(e) => setSessionName(e.target.value)}
                      placeholder="Legacy name (optional)"
                      inputProps={{ sx: { backgroundColor: 'var(--bg-input)' } }}
                    />
                  </div>

                  {sessionType === 'quiz' && (
                    <div className="form-group quiz-builder">
                      <label><i className="ri-questionnaire-line"></i> Quiz Questions (max 3)</label>
                      {quizQuestions.map((q, qi) => (
                        <div key={qi} className="quiz-question-block bordered">
                          <div className="quiz-question-header">
                            <span className="question-number">Q{qi + 1}</span>
                            {quizQuestions.length > 1 && (
                              <button
                                type="button"
                                className="btn btn-icon btn-remove"
                                onClick={() => removeQuizQuestion(qi)}
                                title="Remove question"
                              >
                                <i className="ri-close-line"></i>
                              </button>
                            )}
                          </div>
                          <TextField
                            variant="outlined"
                            fullWidth
                            size="small"
                            value={q.text}
                            onChange={(e) => updateQuizQuestion(qi, 'text', e.target.value)}
                            placeholder="Enter your question here..."
                            inputProps={{ sx: { backgroundColor: 'var(--bg-input)' } }}
                          />
                          <div className="quiz-options-container">
                            <span className="quiz-options-label">
                              <i className="ri-checkbox-circle-line"></i> Options (select correct answer)
                            </span>
                            <RadioGroup
                              value={q.correctIndex}
                              onChange={(e) => updateQuizQuestion(qi, 'correctIndex', Number(e.target.value))}
                            >
                              {q.options.map((opt, oi) => (
                                <div key={oi} className="quiz-option-row">
                                  <FormControlLabel
                                    value={oi}
                                    control={<Radio size="small" title="Mark as correct answer" />}
                                    label=""
                                  />
                                  <TextField
                                    variant="outlined"
                                    fullWidth
                                    size="small"
                                    value={opt}
                                    onChange={(e) => updateQuizOption(qi, oi, e.target.value)}
                                    placeholder={`Option ${oi + 1}`}
                                    inputProps={{ sx: { backgroundColor: 'var(--bg-input)' } }}
                                  />
                                </div>
                              ))}
                            </RadioGroup>
                          </div>
                          <div className="quiz-actions">
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => addOption(qi)}
                              disabled={q.options.length >= 4}
                            >
                              <i className="ri-add-line"></i> Add Option
                            </button>
                          </div>
                        </div>
                      ))}
                      {quizQuestions.length < 3 && (
                        <button type="button" className="btn btn-sm btn-add-question" onClick={addQuizQuestion}>
                          <i className="ri-add-circle-line"></i> Add Another Question
                        </button>
                      )}
                    </div>
                  )}

                  <button type="submit" className="btn btn-success full-width" disabled={creatingSession}>
                    {creatingSession ? (
                      <><i className="ri-loader-4-line ri-spin"></i> Creating...</>
                    ) : (
                      <><i className="ri-add-line"></i> Create Session</>
                    )}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Reports Tab */}
          {activeTab === 'reports' && (
            <div className="tab-content active">
              <div className="reports-header">
                <h2><i className="ri-file-chart-line"></i> All Reports (Across All Sessions)</h2>
                {reports.length > 0 && (
                  <div className="reports-filters">
                    <FormControl variant="standard" className="filter-select" sx={{ minWidth: 150 }}>
                      <Select
                        value={reportCourseFilter}
                        onChange={(e) => setReportCourseFilter(e.target.value)}
                        displayEmpty
                        renderValue={(val) => {
                          if (val === 'all') return 'All Courses';
                          const course = courses.find(c => c.id === val);
                          return course ? course.course_code : 'All Courses';
                        }}
                      >
                        <MenuItem value="all">All Courses</MenuItem>
                        {courses.map(course => (
                          <MenuItem key={course.id} value={course.id}>
                            {course.course_code}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                    <FormControl variant="standard" className="filter-select" sx={{ minWidth: 150 }}>
                      <Select
                        value={reportSort}
                        onChange={(e) => setReportSort(e.target.value)}
                      >
                        <MenuItem value="newest">Newest First</MenuItem>
                        <MenuItem value="oldest">Oldest First</MenuItem>
                        <MenuItem value="highest">Highest Focus</MenuItem>
                        <MenuItem value="lowest">Lowest Focus</MenuItem>
                      </Select>
                    </FormControl>
                  </div>
                )}
              </div>
              {loading ? (
                <div className="loading">Loading reports...</div>
              ) : reports.length > 0 ? (
                <div className="reports-list">
                  {getFilteredReports().map((report) => (
                    <div key={report.id} className="report-item">
                      <div className="report-info">
                        <div className="report-course">
                          <strong>{report.student?.name}</strong> - {report.course?.course_code}
                        </div>
                        <div className="report-date">
                          {report.session?.session_name} | {formatDateTimeWithRelative(report.created_at)}
                          {Number.isFinite(Number(report.duration)) ? ` (${formatDuration(report.duration)})` : ''}
                        </div>
                        {(report.session_type || report.session_title) && (
                          <div className="report-meta">
                            <span className={`session-badge ${report.session_type}`}>
                              {report.session_type === 'quiz' ? 'Quiz' : 'Lecture'}
                            </span>
                            {report.session_title && (
                              <span className="session-title">{report.session_title}</span>
                            )}
                          </div>
                        )}
                      </div>
                      <div className={`focus-score ${getFocusClass(report.focus_percentage)}`}>
                        {report.focus_percentage}%
                      </div>
                      {report.session_type === 'quiz' && report.quiz_score != null && (
                        <div className="focus-score quiz-score">
                          {report.quiz_score}/{report.quiz_max}
                        </div>
                      )}
                      <button className="btn btn-primary" onClick={() => downloadReport(report.id)}>
                        <i className="ri-download-line"></i> PDF
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-state">
                  <i className="ri-file-list-line"></i>
                  <p>No reports yet. Students will generate reports after joining focus detection sessions.</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Students Modal */}
      {showStudentsModal && (
        <div className="modal show" onClick={(e) => e.target.className.includes('modal') && setShowStudentsModal(false)}>
          <div className="modal-content">
            <div className="modal-header">
              <h3>Enrolled Students - {modalCourse?.course_name}</h3>
              <button className="close-modal" onClick={() => setShowStudentsModal(false)}>
                <i className="ri-close-line"></i>
              </button>
            </div>
            <div className="modal-body">
              {modalStudents.length > 0 ? (
                <table className="students-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Student Name</th>
                      <th>Email</th>
                    </tr>
                  </thead>
                  <tbody>
                    {modalStudents.map((student, index) => (
                      <tr key={student.id}>
                        <td>{index + 1}</td>
                        <td>{student.name}</td>
                        <td>{student.email}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="empty-state">No students enrolled yet</div>
              )}
            </div>
          </div>
        </div>
      )}

      {reportModalOpen && (
        <div
          className="session-report-modal-overlay"
          onClick={() => setReportModalOpen(false)}
        >
          <div
            className="session-report-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3>{selectedSessionInfo?.title} - Session Reports</h3>
              <button className="close-btn" onClick={() => setReportModalOpen(false)}>
                <i className="ri-close-line"></i>
              </button>
            </div>

            <div className="modal-body">
              <div className="session-report-header">
                <div className="session-report-meta">
                  <div className="session-report-title-row">
                    <span className={`session-badge ${selectedSessionInfo?.session_type || 'lecture'}`}>
                      {selectedSessionInfo?.session_type === 'quiz' ? 'Quiz' : 'Lecture'}
                    </span>
                    <h3 className="session-report-title">
                      {selectedSessionInfo?.title || 'Session'} - Session Reports
                    </h3>
                  </div>
                  <div className="session-report-submeta">
                    {selectedSessionInfo?.course?.course_code && (
                      <span><i className="ri-book-line"></i> {selectedSessionInfo.course.course_code} - {selectedSessionInfo.course.course_name}</span>
                    )}
                    {selectedSessionInfo?.start_time && (
                      <span><i className="ri-timer-line"></i> {formatDateTimeWithRelative(selectedSessionInfo.start_time)}</span>
                    )}
                  </div>
                </div>
                <div className="session-report-summary">
                  <div className="summary-chip">
                    <i className="ri-bar-chart-line"></i>
                    <span>{selectedSessionReports.length} reports</span>
                  </div>
                  {selectedSessionReports.length > 0 && (
                    <div className="summary-chip">
                      <i className="ri-focus-line"></i>
                      <span>
                        Avg Focus {Math.round(selectedSessionReports.reduce((sum, r) => sum + (r.focus_percentage || 0), 0) / selectedSessionReports.length)}%
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {sessionReportsLoading ? (
                <div className="loading">Loading session reports...</div>
              ) : (
                <>
                  {selectedSessionReports.length === 0 && (
                    <p>No reports found for this session.</p>
                  )}

                  {selectedSessionReports.length > 0 && (
                    <div className="report-table-wrapper">
                      <table className="report-table">
                        <thead>
                          <tr>
                            <th>Student</th>
                            <th>Focus %</th>
                            <th>Quiz Score</th>
                            <th>Report</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedSessionReports.map((r) => (
                            <tr key={r.id}>
                              <td>{r.student_name}</td>
                              <td>{r.focus_percentage}%</td>
                              <td>
                                {r.session_type === 'quiz'
                                  ? `${r.quiz_score}/${r.quiz_max}`
                                  : '-'}
                              </td>
                              <td>
                                <a
                                  className="btn btn-sm btn-primary"
                                  href={r.report_path}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  <i className="ri-download-2-line"></i> PDF
                                </a>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeacherDashboard;
