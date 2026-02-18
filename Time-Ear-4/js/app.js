

  // ═══════════════════════════════════
  //   ALPINE DATA
  // ═══════════════════════════════════
  function flowForge() {
    return {
      // State
      activeScreen: 'ignition',
      missionInput: '',

      // Inject Modules (Separation of Concerns via Spread Operator)
      ...canvasModule,
      ...sessionModule,
      ...audioModule, // Tambahkan ini (pastikan variable audioModule tersedia)
    
    addTagToInput(cat) {
        const tag = '#' + cat + ' ';
        // Append tag at the end (lebih natural untuk flow mengetik)
        this.taskInput = this.taskInput + tag;
        
        this.$nextTick(() => {
             if(this.$refs.bentoInput) this.$refs.bentoInput.focus();
        });
      },
    
    newTaskPriority: 'normal', // State untuk tombol toggle priority
      newTaskDuration: null,     // State untuk tombol toggle durasi

      // Session
      session: {
        isActive: false,
        isPaused: false,
    
    isFinished: false,
    
        startTime: null,
        pausedAt: null,
        elapsedSeconds: 0,
        timerInterval: null,
      },

      // Prefs
      prefs: {
        theme: 'dark',
        typography: 'minimalist',
        motion: 'normal',
        audio: { enabled: true, volume: 60, type: 'brown' },
        sessionGoalMinutes: 25,
      },

      // YouTube Player State
      youtubePlayer: {
        isReady: false,
        isPlaying: false,
        currentVideoId: null,
        currentVideoTitle: null,
        error: null
      },

      // Stats
      stats: { totalSessions: 0, totalMinutes: 0, totalXP: 0, currentStreak: 0 },

      // Tasks
      tasks: [],

      // Modals
      showReceiptModal: false,
      showSettingsModal: false,
      showYouTubeModal: false,

      // YouTube Input State
      youtubeInput: {
        url: '',
        isValidating: false,
        error: null
      },

      // Receipt
      lastReceipt: {
        mission: '', durationMin: 0, xp: 0, focusLevel: 'SUSTAINED',
        endedAt: null, ariaAnnounce: '', sessionId: null
      },

      // Toasts
      toasts: [],

      // Suggestions
      suggestions: [
        'Selesaikan proposal klien',
        'Baca 2 chapter buku',
        'Coding fitur baru',
        'Riset kompetitor',
        'Review PR tim',
      ],
      suggestionIdx: 0,

      // ─── COMPUTED ───────────────────
      

      get navIndicatorLeft() {
        return { ignition: 0, cockpit: 33.33, bento: 66.66 }[this.activeScreen] || 0;
      },

      // ─── INIT ───────────────────────
      init() {
        // Load from localStorage
        const data = getStorage() || defaultData();
        const p = data.user?.preferences || {};
        this.prefs = {
          theme:               p.theme              || 'dark',
          typography:          p.typography         || 'minimalist',
          motion:              p.motion             || 'normal',
          audio:               p.audio              || { enabled: true, volume: 60, type: 'brown' },
          sessionGoalMinutes:  p.sessionGoalMinutes || 25,
        };

        // Initialize YouTube audio structure if not exists (Data Migration)
        if (!this.prefs.audio.youtube) {
          this.prefs.audio.youtube = {
            savedLinks: [],
            defaultLinkId: null
          };
          // Save migrated structure
          this.savePrefs();
        }

        // Ensure savedLinks is an array
        if (!Array.isArray(this.prefs.audio.youtube.savedLinks)) {
          this.prefs.audio.youtube.savedLinks = [];
        }

        // Ensure all saved links have required fields (Data Migration)
        this.prefs.audio.youtube.savedLinks = this.prefs.audio.youtube.savedLinks.map(link => ({
          id: link.id,
          title: link.title || 'YouTube Video',
          url: link.url || `https://www.youtube.com/watch?v=${link.id}`,
          thumbnail: link.thumbnail || `https://i.ytimg.com/vi/${link.id}/mqdefault.jpg`,
          duration: link.duration || null,
          addedAt: link.addedAt || new Date().toISOString(),
          playCount: link.playCount || 0
        }));

        // Validate defaultLinkId exists in savedLinks
        if (this.prefs.audio.youtube.defaultLinkId) {
          const defaultExists = this.prefs.audio.youtube.savedLinks.some(l => l.id === this.prefs.audio.youtube.defaultLinkId);
          if (!defaultExists) {
            this.prefs.audio.youtube.defaultLinkId = null;
          }
        }

        // Set default to first link if no default exists but links exist
        if (!this.prefs.audio.youtube.defaultLinkId && this.prefs.audio.youtube.savedLinks.length > 0) {
          this.prefs.audio.youtube.defaultLinkId = this.prefs.audio.youtube.savedLinks[0].id;
        }

        // Load current video if YouTube type is selected and default exists
        if (this.prefs.audio.type === 'youtube' && this.prefs.audio.youtube.defaultLinkId) {
          const defaultLink = this.prefs.audio.youtube.savedLinks.find(l => l.id === this.prefs.audio.youtube.defaultLinkId);
          if (defaultLink) {
            this.youtubePlayer.currentVideoId = defaultLink.id;
            this.youtubePlayer.currentVideoTitle = defaultLink.title;
          }
        }

        // Initialize YouTube player state
        this.youtubePlayer = {
          isReady: false,
          isPlaying: false,
          currentVideoId: null,
          currentVideoTitle: null,
          error: null
        };

        // Wait for YouTube API to be ready
        if (checkYouTubeAPIReady()) {
          // API already ready
        } else {
          // Poll for API readiness
          const checkAPI = setInterval(() => {
            if (checkYouTubeAPIReady()) {
              clearInterval(checkAPI);
            }
          }, 100);
          setTimeout(() => clearInterval(checkAPI), 5000); // Timeout after 5s
        }
        this.stats   = data.user?.stats   || { totalSessions: 0, totalMinutes: 0, totalXP: 0, currentStreak: 0 };
        this.tasks   = data.tasks         || [];

        // Check system motion preference
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches && this.prefs.motion === 'normal') {
          this.prefs.motion = 'reduced';
        }

        // Load active mission
        const missions = data.missions || [];
        const activeMission = missions.find(m => m.status === 'active');
        if (activeMission) {
          this.currentMission = activeMission;
          this.lockedState = 'locked';
        }

        // Autofocus input on ignition
        this.$nextTick(() => {
          if (this.$refs.missionInput) {
            setTimeout(() => this.$refs.missionInput.focus(), 250);
          }
        });

        // Handle tab visibility (Background Play Support)
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden && this.session.isActive && !this.session.isPaused && this.session.startTime) {
            
            const now = Date.now();
            const realElapsed = Math.floor((now - this.session.startTime) / 1000);
            
            // Logic anti-lonjakan:
            if (!isNaN(realElapsed) && realElapsed > this.session.elapsedSeconds) {
               this.session.elapsedSeconds = realElapsed;
            }
          }
        });

        // ─── MIGRATION: Give coordinates to old tasks ───
        if (this.tasks.length > 0) {
           let needsSave = false;
           this.tasks.forEach(t => {
              if (t.x === undefined) {
                 // Random scatter agar tidak menumpuk
                 t.x = (Math.random() * 300) - 150 + (window.innerWidth / 2);
                 t.y = (Math.random() * 300) - 150 + (window.innerHeight / 2);
                 t.parentId = null; // Default tidak terhubung
                 needsSave = true;
              }
           });
           if (needsSave) this.saveTasks();
        }
        
        // Center canvas on start
        this.pan = { x: 0, y: 0 };

        // ─── TAMBAHAN: DETAK JANTUNG BENTO ───
        // Ini memastikan visualisasi Bento ikut "hidup" saat Timer berjalan
        setInterval(() => {
           if (this.session.isActive && !this.session.isPaused) {
               // Kita update sedikit variabel dummy untuk memancing re-render efek visual
               // (Misalnya efek glow yang berdenyut seiring waktu)
               this.session.elapsedSeconds = this.session.elapsedSeconds; 
           }
        }, 1000);
      }, // <--- JANGAN LUPA TANDA KOMA INI. INI WAJIB ADA.


      // Helper untuk membuat garis lengkung organik (Bezier Curve)
      // Delegasi ke FlowMath (Utils)
      getCurvePath(parentId, childX, childY) {
          return FlowMath.calculateBezierPath(
             this.getNodeX(parentId),
             this.getNodeY(parentId),
             childX + this.pan.x,
             childY + this.pan.y
          );
      },

  
      // ─── NAVIGATION ─────────────────
      goToScreen(screen) {
        this.activeScreen = screen;
        if (screen === 'ignition' && !this.currentMission) {
          this.$nextTick(() => {
            if (this.$refs.missionInput) this.$refs.missionInput.focus();
          });
        }
      },

      // ─── MISSION ────────────────────
      lockMission() {
        const text = this.missionInput.trim();
        if (text.length < 3) return;
        this.lockedState = 'locking';

        setTimeout(() => {
          const mission = {
            id: generateUUID(),
            text,
            createdAt: new Date().toISOString(),
            status: 'active'
          };
          this.currentMission = mission;
          this.lockedState = 'locked';
          this.missionInput = '';

          // Save
          const data = getStorage() || defaultData();
          // Close previous active missions
          (data.missions || []).forEach(m => { if (m.status === 'active') m.status = 'abandoned'; });
          data.missions.push(mission);
          setStorage(data);

          this.showToast('Target dikunci! ', 'success', '');
          this.launchConfetti();
        }, 400);
      },

      resetMission() {
        this.lockedState = 'empty';
        this.currentMission = null;
        const data = getStorage() || defaultData();
        (data.missions || []).forEach(m => { if (m.status === 'active') m.status = 'abandoned'; });
        setStorage(data);
        this.$nextTick(() => {
          if (this.$refs.missionInput) this.$refs.missionInput.focus();
        });
      },

      

      // ─── AUDIO ──────────────────────
      toggleAudio() {
        if (!this.prefs.audio.enabled && this.session.isActive) {
          // Stop current audio based on type
          if (this.prefs.audio.type === 'youtube') {
            pauseYouTubeAudio();
          } else {
            stopNoise();
          }
        } else if (this.prefs.audio.enabled && this.session.isActive) {
          // Play audio based on type
          if (this.prefs.audio.type === 'youtube') {
            const videoId = this.youtubePlayer.currentVideoId;
            if (videoId) {
              playYouTubeAudio(videoId, this.prefs.audio.volume);
            } else {
              this.showToast('Pilih video YouTube terlebih dahulu', 'error', '⚠');
            }
          } else {
            playNoise(this.prefs.audio.type, this.prefs.audio.volume);
          }
        }
        this.savePrefs();
      },

      // Helper baru untuk mendapatkan judul audio
      getAudioTitle() {
        if (this.prefs.audio.type === 'youtube') {
           // Jika ada judul video youtube, gunakan itu. Jika loading, tampilkan placeholder
           return this.youtubePlayer.currentVideoTitle || 'Memuat YouTube Audio...';
        } else if (this.prefs.audio.type === 'brown') {
           return '🌊 Deep Brown Noise';
        } else if (this.prefs.audio.type === 'white') {
           return '⚪ Soft White Noise';
        }
        return 'Audio Ready';
      },

      restartAudioIfPlaying() {
        this.savePrefs();
        if (this.session.isActive && this.prefs.audio.enabled) {
          if (this.prefs.audio.type === 'youtube') {
            const videoId = this.youtubePlayer.currentVideoId;
            if (videoId) {
              playYouTubeAudio(videoId, this.prefs.audio.volume);
            }
          } else {
            playNoise(this.prefs.audio.type, this.prefs.audio.volume);
          }
        }
      },

      handleAudioTypeChange() {
        if (this.prefs.audio.type === 'youtube') {
          // Open YouTube modal jika belum ada saved links atau user ingin menambah
          if (!this.prefs.audio.youtube?.savedLinks || this.prefs.audio.youtube.savedLinks.length === 0) {
            this.showYouTubeModal = true;
          } else {
            // Jika ada saved links, langsung play yang pertama atau default
            const defaultLink = this.prefs.audio.youtube.savedLinks.find(l => l.id === this.prefs.audio.youtube.defaultLinkId) 
                              || this.prefs.audio.youtube.savedLinks[0];
            if (defaultLink) {
              this.playYouTubeVideo(defaultLink.id, defaultLink.title);
            }
          }
        } else {
          // Switch dari YouTube ke noise
          if (this.session.isActive && this.prefs.audio.enabled) {
            stopYouTubeAudio();
            this.youtubePlayer.isPlaying = false;
            playNoise(this.prefs.audio.type, this.prefs.audio.volume);
          }
        }
        this.restartAudioIfPlaying();
      },

      updateAudioVolume() {
        if (this.prefs.audio.type === 'youtube') {
          setYouTubeVolume(Number(this.prefs.audio.volume));
        } else {
          setNoiseVolume(Number(this.prefs.audio.volume));
        }
        this.savePrefs();
      },

      // ─── YOUTUBE AUDIO ───────────────
      extractYouTubeVideoId(url) {
        return extractYouTubeVideoId(url);
      },

      validateYouTubeUrl(url) {
        const result = validateYouTubeUrl(url);
        if (!result.isValid) {
          this.youtubePlayer.error = result.error;
          this.showToast(result.error, 'error', '⚠');
        } else {
          this.youtubePlayer.error = null;
        }
        return result;
      },

      playYouTubeVideo(videoId, title = null) {
        if (!videoId) {
          this.showToast('Video ID tidak valid', 'error', '⚠');
          return false;
        }

        this.youtubePlayer.currentVideoId = videoId;
        this.youtubePlayer.currentVideoTitle = title || 'YouTube Audio';
        this.youtubePlayer.error = null;

        // Increment play count
        if (this.prefs.audio.youtube?.savedLinks) {
          const link = this.prefs.audio.youtube.savedLinks.find(l => l.id === videoId);
          if (link) {
            link.playCount = (link.playCount || 0) + 1;
            // Update title if not set
            if (!title && link.title) {
              this.youtubePlayer.currentVideoTitle = link.title;
            }
          }
        }

        const success = playYouTubeAudio(videoId, this.prefs.audio.volume);
        if (success) {
          this.youtubePlayer.isPlaying = true;
          if (this.prefs.audio.type !== 'youtube') {
            // Switch to YouTube type
            this.prefs.audio.type = 'youtube';
            // Stop noise if playing
            if (this.session.isActive) {
              stopNoise();
            }
          }
          this.savePrefs();
        } else {
          this.showToast('Gagal memutar video', 'error', '⚠');
        }
        return success;
      },

      pauseYouTubeVideo() {
        const success = pauseYouTubeAudio();
        if (success) {
          this.youtubePlayer.isPlaying = false;
        }
        return success;
      },

      stopYouTubeVideo() {
        const success = stopYouTubeAudio();
        if (success) {
          this.youtubePlayer.isPlaying = false;
        }
        return success;
      },

      // ─── YOUTUBE LINKS MANAGEMENT ─────
      

      async addYouTubeLink() {
        const url = this.youtubeInput.url.trim();
        if (!url) {
          this.youtubeInput.error = 'URL tidak boleh kosong';
          return;
        }

        this.youtubeInput.isValidating = true;
        this.youtubeInput.error = null;

        const validation = this.validateYouTubeUrl(url);
        if (!validation.isValid) {
          this.youtubeInput.isValidating = false;
          this.youtubeInput.error = validation.error;
          return;
        }

        const videoId = validation.videoId;

        // Check if link already exists
        if (!this.prefs.audio.youtube) {
          this.prefs.audio.youtube = { savedLinks: [], defaultLinkId: null };
        }

        const existingLink = this.prefs.audio.youtube.savedLinks.find(l => l.id === videoId);
        if (existingLink) {
          this.youtubeInput.isValidating = false;
          this.youtubeInput.error = 'Link sudah tersimpan';
          this.showToast('Link sudah ada di daftar', 'info', 'ℹ');
          return;
        }

        try {
          // Fetch video info
          const videoInfo = await YouTubeAPI.fetchVideoInfo(videoId);
          
          const newLink = {
            id: videoId,
            title: videoInfo.title,
            url: `https://www.youtube.com/watch?v=${videoId}`,
            thumbnail: videoInfo.thumbnail,
            duration: videoInfo.duration,
            addedAt: new Date().toISOString(),
            playCount: 0
          };

          // Add to saved links
          if (!this.prefs.audio.youtube.savedLinks) {
            this.prefs.audio.youtube.savedLinks = [];
          }
          this.prefs.audio.youtube.savedLinks.push(newLink);

          // Set as default if it's the first link
          if (this.prefs.audio.youtube.savedLinks.length === 1) {
            this.prefs.audio.youtube.defaultLinkId = videoId;
          }

          // Clear input
          this.youtubeInput.url = '';
          this.youtubeInput.error = null;
          this.youtubeInput.isValidating = false;

          // Save preferences
          this.savePrefs();

          this.showToast('Link YouTube ditambahkan!', 'success', '✓');
        } catch (error) {
          console.error('Error adding YouTube link:', error);
          this.youtubeInput.error = 'Gagal menambahkan link. Coba lagi.';
          this.youtubeInput.isValidating = false;
          this.showToast('Gagal menambahkan link', 'error', '✕');
        }
      },

      deleteYouTubeLink(videoId) {
        if (!this.prefs.audio.youtube?.savedLinks) return;

        const index = this.prefs.audio.youtube.savedLinks.findIndex(l => l.id === videoId);
        if (index === -1) return;

        const deleted = this.prefs.audio.youtube.savedLinks[index];
        
        // If deleting currently playing video, stop it
        if (this.youtubePlayer.currentVideoId === videoId) {
          this.stopYouTubeVideo();
          this.youtubePlayer.currentVideoId = null;
          this.youtubePlayer.currentVideoTitle = null;
          
          // Switch to noise if no other links
          if (this.prefs.audio.youtube.savedLinks.length === 1) {
            this.prefs.audio.type = 'brown';
            this.restartAudioIfPlaying();
          }
        }

        // Remove from saved links
        this.prefs.audio.youtube.savedLinks.splice(index, 1);

        // Update default if needed
        if (this.prefs.audio.youtube.defaultLinkId === videoId) {
          this.prefs.audio.youtube.defaultLinkId = this.prefs.audio.youtube.savedLinks.length > 0 
            ? this.prefs.audio.youtube.savedLinks[0].id 
            : null;
        }

        this.savePrefs();
        this.showToast('Link dihapus', 'success', '✓');
      },

      handleYouTubePaste(event) {
        // Auto-extract URL dari clipboard
        const pastedText = (event.clipboardData || window.clipboardData).getData('text');
        if (pastedText) {
          this.youtubeInput.url = pastedText;
          // Validate immediately
          this.$nextTick(() => {
            const validation = this.validateYouTubeUrl(pastedText);
            if (!validation.isValid) {
              this.youtubeInput.error = validation.error;
            }
          });
        }
      },

      formatDuration(seconds) {
        if (!seconds) return '';
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        const secs = seconds % 60;
        
        if (hours > 0) {
          return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        }
        return `${minutes}:${String(secs).padStart(2, '0')}`;
      },

      // ─── YOUTUBE DEFAULT LINK ──────────
      setDefaultYouTubeLink(videoId) {
        if (!this.prefs.audio.youtube?.savedLinks) {
          this.showToast('Tidak ada link tersimpan', 'error', '⚠');
          return;
        }

        const link = this.prefs.audio.youtube.savedLinks.find(l => l.id === videoId);
        if (!link) {
          this.showToast('Link tidak ditemukan', 'error', '⚠');
          return;
        }

        this.prefs.audio.youtube.defaultLinkId = videoId;
        this.savePrefs();
        this.showToast(`"${link.title}" diatur sebagai default`, 'success', '✓');
      },

      // ─── TIMER HELPERS ──────────────
      getTimerOffset() {
        return SessionUtils.getTimerOffset(
          this.sessionMode, 
          this.session.elapsedSeconds, 
          this.targetMinutes, 
          this.prefs.sessionGoalMinutes
        );
      },

      formatElapsed(secs) {
        return SessionUtils.formatElapsed(secs);
      },

      // ─── XP / FOCUS ─────────────────
      calculateXP(durationSeconds) {
        return SessionUtils.calculateXP(durationSeconds);
      },

      getFocusLevel(durationMinutes) {
        return SessionUtils.getFocusLevel(durationMinutes);
      },

      getFocusEmoji(level) {
        return { SUSTAINED: '🔵', DEEP: '🟣', EPIC: '⚡' }[level] || '🔵';
      },

      getCatColor(cat) {
        return FlowMath.getCategoryColor(cat);
      },

      // ─── EXPORT ─────────────────────
      async exportGrid() {
        const el = document.getElementById('bento-grid');
        if (!el || typeof html2canvas === 'undefined') {
          this.showToast('Export tidak tersedia', 'error', '⚠');
          return;
        }
        this.showToast('Membuat gambar…', 'info', '📸');
        try {
          const canvas = await html2canvas(el, { scale: 2, backgroundColor: getComputedStyle(document.documentElement).getPropertyValue('--color-surface-0').trim() || '#0e0e12' });
          const url = canvas.toDataURL('image/png');
          const a = document.createElement('a');
          a.href = url;
          a.download = `flow-grid-${new Date().toISOString().slice(0,10)}.png`;
          a.click();
          this.showToast('Grid tersimpan!', 'success', '✓');
        } catch (e) {
          this.showToast('Export gagal', 'error', '✕');
        }
      },

      async shareReceipt() {
        if (navigator.share) {
          navigator.share({ title: 'TIME EAR — Mission Done!', text: `✓ ${this.lastReceipt.mission} · ${this.lastReceipt.durationMin} menit · +${this.lastReceipt.xp} XP #FlowForge` });
        } else {
          await this.downloadReceipt();
        }
      },

      async downloadReceipt() {
        const el = document.getElementById('receipt-export-card');
        if (!el || typeof html2canvas === 'undefined') { this.showToast('Tidak tersedia', 'error', '⚠'); return; }
        try {
          const canvas = await html2canvas(el, { scale: 2, backgroundColor: null });
          const url = canvas.toDataURL('image/png');
          const a = document.createElement('a');
          a.href = url;
          a.download = `mission-${this.lastReceipt.mission.slice(0,20).replace(/\s+/g,'-')}-${new Date().toISOString().slice(0,10)}.png`;
          a.click();
          this.showToast('Gambar tersimpan!', 'success', '✓');
        } catch { this.showToast('Gagal menyimpan', 'error', '✕'); }
      },

      // ─── SETTINGS ───────────────────
      openSettings() { this.showSettingsModal = true; },

      savePrefs() {
        try {
          const data = getStorage() || defaultData();
          data.user.preferences = { ...this.prefs };
          setStorage(data);
        } catch (error) {
          console.error('Failed to save preferences:', error);
          if (error.message && error.message.includes('Storage penuh')) {
            this.showToast('Storage penuh. Hapus beberapa link YouTube atau data lama.', 'error', '⚠');
          } else {
            this.showToast('Gagal menyimpan pengaturan', 'error', '✕');
          }
        }
      },

      // ─── TOAST ──────────────────────
      showToast(message, type = 'info', icon = 'ℹ', duration = 3000, undoFn = null) {
        const id = generateUUID();
        const iconMap = { success: '✓', error: '✕', info: 'ℹ', undo: '↶' };
        this.toasts.push({ id, message, type, icon: icon || iconMap[type] || 'ℹ', undoFn, leaving: false });
        if (duration > 0) {
          setTimeout(() => this.dismissToast(id), duration);
        }
        return id;
      },

      dismissToast(id) {
        const t = this.toasts.find(t => t.id === id);
        if (t) {
          t.leaving = true;
          setTimeout(() => {
            this.toasts = this.toasts.filter(t => t.id !== id);
          }, 200);
        }
      },

      dismissAllToasts() {
        this.toasts.forEach(t => this.dismissToast(t.id));
      },

      // ─── FORMATTERS ─────────────────
      formatDate(iso) {
        if (!iso) return '';
        return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
      },

      formatTime(iso) {
        return DateUtils.formatTime(iso);
      },

      formatDateTime(iso) {
        return DateUtils.formatDateTime(iso);
      },

      // ─── CONFETTI ───────────────────
      // ─── CONFETTI ───────────────────
      launchConfetti() {
        UIUtils.launchConfetti(this.prefs.motion);
      },
    };
  }

  // Prevent Safari bounce
  document.addEventListener('touchmove', (e) => {
    if (e.target.closest('.screen') || e.target.closest('.modal-sheet')) return;
    e.preventDefault();
  }, { passive: false });