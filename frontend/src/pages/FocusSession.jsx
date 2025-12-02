import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Radio, RadioGroup, FormControlLabel } from '@mui/material';
import { sessionAPI, studentAPI } from '../services/api';
import { formatTimer } from '../utils/dateFormat';
import '../styles/FocusSession.css';

const FocusSession = () => {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [isRunning, setIsRunning] = useState(false);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [sessionStatus, setSessionStatus] = useState('not_started'); // not_started, running, ended
  const [sessionMeta, setSessionMeta] = useState(null);
  const [quizAnswers, setQuizAnswers] = useState([]);
  const [quizResult, setQuizResult] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [latestReportId, setLatestReportId] = useState(null);

  const videoRef = useRef(null);
  const timerRef = useRef(null);
  const isRunningRef = useRef(isRunning);

  // Keep ref in sync with state for beforeunload handler
  useEffect(() => {
    isRunningRef.current = isRunning;
  }, [isRunning]);

  // Track tab switches
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && isRunning) {
        sessionAPI.recordTabSwitch(sessionId, {
          timestamp: new Date().toISOString(),
          reason: 'visibilitychange',
        });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [isRunning, sessionId]);

  // Beforeunload warning - prevent accidental navigation during active session
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (isRunningRef.current) {
        e.preventDefault();
        e.returnValue = 'You have an active focus session. Are you sure you want to leave? Your session will be stopped.';
        return e.returnValue;
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  // Timer effect
  useEffect(() => {
    if (isRunning) {
      timerRef.current = setInterval(() => {
        setElapsedTime((prev) => prev + 1);
      }, 1000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    }

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [isRunning]);

  // Load session metadata
  useEffect(() => {
    const loadMeta = async () => {
      try {
        const res = await sessionAPI.getMeta(sessionId);
        setSessionMeta(res.data);
        if (res.data?.session_type === 'quiz' && res.data.quiz?.questions) {
          setQuizAnswers(new Array(res.data.quiz.questions.length).fill(null));
        }
      } catch (e) {
        setError('Failed to load session details.');
      }
    };
    loadMeta();
  }, [sessionId]);

  const startSession = async () => {
    setLoading(true);
    setError('');

    try {
      await sessionAPI.start(sessionId);
      setIsRunning(true);
      setSessionStatus('running');
      setElapsedTime(0);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to start session. Make sure camera is available.');
    } finally {
      setLoading(false);
    }
  };

  // Set video source after isRunning changes and img element is rendered
  useEffect(() => {
    if (isRunning && videoRef.current) {
      videoRef.current.src = sessionAPI.getVideoFeedUrl(sessionId);
    }
  }, [isRunning, sessionId]);

  const stopSession = async () => {
    setLoading(true);

    try {
      const response = await sessionAPI.stop(sessionId);
      setIsRunning(false);
      setSessionStatus('ended');
      setStats(response.data.statistics);
      if (user?.role === 'student') {
        await fetchLatestReport();
      }

      // Clear video
      if (videoRef.current) {
        videoRef.current.src = '';
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to stop session');
    } finally {
      setLoading(false);
    }
  };

  const fetchLatestReport = async () => {
    setReportLoading(true);
    try {
      const res = await studentAPI.getReports();
      const match = res.data?.reports?.find(
        (r) => r.session?.id === sessionId || r.session?.id === String(sessionId),
      );
      if (match) {
        setLatestReportId(match.id);
        return match.id;
      }
      return null;
    } catch (err) {
      console.error('Failed to fetch reports for session', err);
      return null;
    } finally {
      setReportLoading(false);
    }
  };

  const handleViewReport = async () => {
    setError('');
    if (user?.role !== 'student') {
      setError('Reports can only be viewed from a student account.');
      return;
    }

    const reportId = latestReportId || (await fetchLatestReport());
    if (reportId) {
      window.open(studentAPI.downloadReport(reportId), '_blank');
    } else {
      setError('Report not available yet. Please wait a few seconds after ending the session.');
    }
  };

  const submitQuiz = async () => {
    setError('');
    try {
      const res = await sessionAPI.submitQuiz(sessionId, { answers: quizAnswers });
      setQuizResult(res.data);
    } catch (e) {
      setError(e.response?.data?.error || 'Failed to submit quiz');
    }
  };

  const getFocusClass = (percentage) => {
    if (percentage >= 70) return 'good';
    if (percentage >= 50) return 'medium';
    return 'low';
  };

  const getStatusConfig = () => {
    switch (sessionStatus) {
      case 'running':
        return { label: 'Running', className: 'status-running', icon: 'ri-broadcast-line' };
      case 'ended':
        return { label: 'Ended', className: 'status-ended', icon: 'ri-check-line' };
      default:
        return { label: 'Not Started', className: 'status-not-started', icon: 'ri-time-line' };
    }
  };

  const statusConfig = getStatusConfig();

  return (
    <div className="focus-session-page">
      <div className="focus-header">
        <button className="back-btn" onClick={() => navigate(-1)}>
          <i className="ri-arrow-left-line"></i>
          Back
        </button>

        <div className="header-title">
          <span className={`session-type-badge ${sessionMeta?.session_type}`}>
            {sessionMeta?.session_type === 'quiz' ? 'Quiz' : 'Lecture'}
          </span>
          <span className="session-title-text">{sessionMeta?.title}</span>
        </div>
      </div>

      <div className="session-container">
        <div className="session-content">
          <div className="meta-row">
            <span className={`status-pill ${statusConfig.className}`}>
              <i className={statusConfig.icon}></i>
              {statusConfig.label}
            </span>
            {(isRunning || sessionStatus === 'ended') && (
              <span className="timer-display">
                <i className="ri-timer-line"></i>
                {formatTimer(elapsedTime)}
              </span>
            )}
          </div>

          {sessionMeta && (
            <div className="session-details-card">
              {sessionMeta?.instructions && (
                <p className="session-instructions">{sessionMeta.instructions}</p>
              )}

              {sessionMeta?.meeting_link && (
                <button
                  className="btn btn-primary btn-meeting"
                  onClick={() => window.open(sessionMeta.meeting_link, '_blank')}
                >
                  <i className="ri-external-link-line"></i>
                  Join Meeting
                </button>
              )}
            </div>
          )}
          <div className="video-card">
            <div className="video-wrapper">
              {isRunning ? (
                <img
                  ref={videoRef}
                  alt="Focus Detection Feed"
                  className="video-feed"
                />
              ) : (
                <div className="video-placeholder">
                  <i className="ri-camera-line"></i>
                  <p>Camera feed will appear here</p>
                  <p className="hint">Click "Start Session" to begin focus detection</p>
                </div>
              )}
            </div>

            {/* Live timer during session */}
            {isRunning && (
              <div className="live-timer-bar">
                <div className="timer-info">
                  <i className="ri-timer-line"></i>
                  <span className="timer-value">{formatTimer(elapsedTime)}</span>
                </div>
                <div className="timer-info">
                  <i className="ri-broadcast-line"></i>
                  <span>Recording in progress...</span>
                </div>
              </div>
            )}
          </div>

          <div className="controls">
            {!isRunning && sessionStatus !== 'ended' ? (
              <button
                className="btn btn-success btn-large"
                onClick={startSession}
                disabled={loading}
              >
                {loading ? (
                  <>
                    <i className="ri-loader-4-line ri-spin"></i> Starting...
                  </>
                ) : (
                  <>
                    <i className="ri-play-line"></i> Start Session
                  </>
                )}
              </button>
            ) : isRunning ? (
              <button
                className="btn btn-danger btn-large"
                onClick={stopSession}
                disabled={loading}
              >
                {loading ? (
                  <>
                    <i className="ri-loader-4-line ri-spin"></i> Stopping...
                  </>
                ) : (
                  <>
                    <i className="ri-close-circle-line"></i> Stop Session
                  </>
                )}
              </button>
            ) : null}
          </div>

          {error && (
            <div className="error-message">
              <i className="ri-error-warning-line"></i> {error}
            </div>
          )}

          {/* Quiz form for quiz sessions - only visible after session starts */}
          {sessionMeta?.session_type === 'quiz' && sessionMeta?.quiz?.questions && (
            sessionStatus !== 'not_started' ? (
              <div className="quiz-block">
                <h3><i className="ri-question-line"></i> Quiz</h3>
                {sessionMeta.quiz.questions.map((q, qi) => (
                  <div key={qi} className="quiz-question">
                    <p className="quiz-question-text">{q.text}</p>
                    <RadioGroup
                      row
                      name={`q-${qi}`}
                      value={
                        quizAnswers[qi] === null || quizAnswers[qi] === undefined
                          ? ''
                          : String(quizAnswers[qi])
                      }
                      onChange={(e) => {
                        const oi = Number(e.target.value);
                        const next = [...quizAnswers];
                        next[qi] = oi;
                        setQuizAnswers(next);
                      }}
                    >
                      {q.options.map((opt, oi) => (
                        <FormControlLabel
                          key={oi}
                          value={String(oi)}
                          control={<Radio size="small" disabled={!!quizResult} />}
                          label={opt}
                          className="quiz-option"
                        />
                      ))}
                    </RadioGroup>
                  </div>
                ))}
                <button
                  className="btn btn-primary btn-large"
                  type="button"
                  onClick={submitQuiz}
                  disabled={quizResult !== null || quizAnswers.some((a) => a === null)}
                >
                  <i className="ri-checkbox-circle-line"></i> Submit Quiz
                </button>
                {quizResult && (
                  <div className="quiz-result">
                    <i className="ri-award-line"></i> You scored {quizResult.score} / {quizResult.max_score}
                  </div>
                )}
              </div>
            ) : (
              <div className="quiz-block">
                <h3><i className="ri-question-line"></i> Quiz</h3>
                <p className="hint">Start the session to view and answer the quiz.</p>
              </div>
            )
          )}
        </div>

        <div className="stats-section">
          <h2><i className="ri-bar-chart-line"></i> Session Statistics</h2>

          {stats ? (
            <div className="stats-results">
              <div className="stat-item main-stat">
                <div className="stat-label">Focus Score</div>
                <div className={`stat-value large ${getFocusClass(stats.focus_percentage)}`}>
                  {stats.focus_percentage}%
                </div>
              </div>

              <div className="stat-grid">
                <div className="stat-item">
                  <div className="stat-label">Duration</div>
                  <div className="stat-value">
                    {Math.floor(stats.duration / 60)}m {stats.duration % 60}s
                  </div>
                </div>

                <div className="stat-item">
                  <div className="stat-label">Total Frames</div>
                  <div className="stat-value">{stats.total_frames}</div>
                </div>

                <div className="stat-item">
                  <div className="stat-label">Focused Frames</div>
                  <div className="stat-value good">{stats.focused_frames}</div>
                </div>

                <div className="stat-item">
                  <div className="stat-label">Distracted Frames</div>
                  <div className="stat-value low">{stats.distracted_frames}</div>
                </div>

                <div className="stat-item">
                  <div className="stat-label">Tab Switches</div>
                  <div className="stat-value">{stats.tab_switches_count}</div>
                </div>
                {stats.quiz_score != null && (
                  <div className="stat-item">
                    <div className="stat-label">Quiz Score</div>
                    <div className="stat-value">
                      {stats.quiz_score} / {stats.quiz_max}
                    </div>
                  </div>
                )}
              </div>

              <div className="result-message">
                {stats.focus_percentage >= 70 ? (
                  <p className="good"><i className="ri-checkbox-circle-line"></i> Great job! You maintained excellent focus.</p>
                ) : stats.focus_percentage >= 50 ? (
                  <p className="medium"><i className="ri-alert-line"></i> Good effort! Try to minimize distractions next time.</p>
                ) : (
                  <p className="low"><i className="ri-close-circle-line"></i> You seemed distracted. Try to improve your focus.</p>
                )}
              </div>

              {/* Post-session navigation */}
              <div className="post-session-actions">
                <button
                  className="btn btn-primary"
                  onClick={handleViewReport}
                  disabled={reportLoading}
                >
                  {reportLoading ? (
                    <>
                      <i className="ri-loader-4-line ri-spin"></i> Preparing Report...
                    </>
                  ) : (
                    <>
                      <i className="ri-file-chart-line"></i> View Full Report
                    </>
                  )}
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={() => navigate(user?.role === 'teacher' ? '/teacher' : '/student')}
                >
                  <i className="ri-dashboard-line"></i> Back to Dashboard
                </button>
              </div>
            </div>
          ) : (
            <div className="stats-placeholder">
              <i className="ri-line-chart-line"></i>
              <p>Statistics will appear after the session ends</p>
            </div>
          )}
        </div>
      </div>

      {isRunning && (
        <div className="warning-banner">
          <i className="ri-eye-line"></i>
          <span>Focus detection is active. Stay focused and avoid switching tabs!</span>
        </div>
      )}
    </div>
  );
};

export default FocusSession;
