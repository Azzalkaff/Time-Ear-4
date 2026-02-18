const sessionModule = {
  // State Awal (Sudah ada sebelumnya)
  sessionMode: 'open',
  targetMinutes: 25,
  lockedState: 'empty',
  
  // Session Object (Default structure)
  session: {
    isActive: false,
    isPaused: false,
    isFinished: false,
    startTime: null,
    pausedAt: null,
    elapsedSeconds: 0,
    timerInterval: null,
  },

  // ─── METHODS ───
  
  startSession() {
    if (!this.currentMission) {
      this.showToast('Kunci misi dulu!', 'error', '⚠');
      this.goToScreen('ignition');
      return;
    }

    // Wake up audio engine
    if (typeof resumeAudioEngine === 'function') resumeAudioEngine();

    this.session.isActive = true;
    this.session.isPaused = false;
    this.session.isFinished = false;
    
    if (!this.session.pausedAt) this.session.elapsedSeconds = 0;
    
    // Sync Start Time
    this.session.startTime = Date.now() - (this.session.elapsedSeconds * 1000);
    
    if (this.session.timerInterval) clearInterval(this.session.timerInterval);
    
    this.session.timerInterval = setInterval(() => {
      const now = Date.now();
      const diff = Math.floor((now - this.session.startTime) / 1000);
      this.session.elapsedSeconds = diff;

      // Logic Target Mode
      if (this.sessionMode === 'target') {
         const limit = this.targetMinutes * 60;
         const remaining = limit - this.session.elapsedSeconds;
         document.title = `⏳ ${this.formatElapsed(Math.max(0, remaining))} — FLOW FORGE`;
         if (remaining <= 0) {
             this.stopSession(true); 
             this.showToast('Target Waktu Tercapai!', 'success', '🏆');
             return;
         }
      } else {
         document.title = `▶ ${this.formatElapsed(this.session.elapsedSeconds)} — FLOW FORGE`;
      }
    }, 1000);

    this.handleAudioStart(); // Delegasi ke audio handler (nanti di app.js atau module audio)
    document.body.classList.add('session-active');
    this.showToast(this.sessionMode === 'target' ? 'Timer dimulai!' : 'Stopwatch dimulai!', 'success', '▶');
  },

  pauseSession() {
    if (!this.session.isActive) return;
    this.session.isPaused = true;
    clearInterval(this.session.timerInterval);
    document.title = `⏸ ${this.formatElapsed(this.session.elapsedSeconds)} — FLOW FORGE`;
    this.handleAudioPause(); // Delegasi
  },

  resumeSession() {
    if (typeof resumeAudioEngine === 'function') resumeAudioEngine();
    this.session.isPaused = false;
    this.session.startTime = Date.now() - (this.session.elapsedSeconds * 1000);

    this.session.timerInterval = setInterval(() => {
      const now = Date.now();
      const diff = Math.floor((now - this.session.startTime) / 1000);
      this.session.elapsedSeconds = diff;
  
      const displayTime = this.sessionMode === 'target' 
         ? Math.max(0, (this.targetMinutes * 60) - this.session.elapsedSeconds)
         : this.session.elapsedSeconds;
         
      document.title = `▶ ${this.formatElapsed(displayTime)} — FLOW FORGE`;

      if (this.sessionMode === 'target' && displayTime <= 0) {
          this.stopSession(true);
          this.showToast('Target Waktu Tercapai!', 'success', '🏆');
      }
    }, 1000);
    
    this.handleAudioResume(); // Delegasi
    this.dismissAllToasts();
  },

  stopSession(autoFinish = false) {
    clearInterval(this.session.timerInterval);
    this.session.isActive = false; 
    this.session.isPaused = false;
    this.session.isFinished = true;

    document.body.classList.remove('session-active');
    document.title = '✓ MISSION COMPLETE';
    
    this.handleAudioStop(); // Delegasi

    // Kalkulasi Data
    const duration = this.session.elapsedSeconds;
    const durationMin = Math.floor(duration / 60);
    const xp = this.calculateXP(duration);
    const focusLevel = this.getFocusLevel(durationMin);

    // Update Stats
    this.stats.totalSessions++;
    this.stats.totalMinutes += durationMin;
    this.stats.totalXP += xp;

    // Save History
    const sessionData = {
      id: generateUUID(),
      missionId: this.currentMission?.id,
      startedAt: new Date(Date.now() - duration * 1000).toISOString(),
      endedAt: new Date().toISOString(),
      durationSeconds: duration,
      xp,
      focusLevel
    };
    
    const data = getStorage() || defaultData();
    data.sessions = data.sessions || [];
    data.sessions.push(sessionData);
    data.user.stats = this.stats;
    setStorage(data);
    
    this.lastReceipt = {
      mission: this.currentMission?.text || '',
      durationMin, xp, focusLevel
    };

    this.launchConfetti();
  },

  completeAndReset() {
    this.session.isFinished = false;
    this.session.elapsedSeconds = 0;
    this.resetMission(); 
  },
  
  // Helpers yang dipindahkan ke sini karena terkait erat
  getTimerOffset() {
    return SessionUtils.getTimerOffset(
      this.sessionMode, this.session.elapsedSeconds, this.targetMinutes, this.prefs.sessionGoalMinutes
    );
  }
};