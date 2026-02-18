const audioModule = {
  // State
  youtubePlayer: {
    isReady: false, isPlaying: false,
    currentVideoId: null, currentVideoTitle: null, error: null
  },
  youtubeInput: { url: '', isValidating: false, error: null },

  // Methods
  handleAudioStart() {
    if (!this.prefs.audio.enabled) return;
    try {
      if (this.prefs.audio.type === 'youtube') {
        this.resumeYouTubeStrategy();
      } else {
        playNoise(this.prefs.audio.type, this.prefs.audio.volume);
      }
    } catch (e) { console.warn("Audio error:", e); }
  },

  handleAudioPause() {
    if (this.prefs.audio.enabled) {
      if (this.prefs.audio.type === 'youtube') {
        pauseYouTubeAudio();
        this.youtubePlayer.isPlaying = false;
      } else {
        stopNoise();
      }
    }
  },

  handleAudioResume() {
      this.handleAudioStart();
  },

  handleAudioStop() {
    if (this.prefs.audio.type === 'youtube') {
      stopYouTubeAudio();
      this.youtubePlayer.isPlaying = false;
    } else {
      stopNoise();
    }
  },

  resumeYouTubeStrategy() {
      // Try current, then default, then first
      let videoId = this.youtubePlayer.currentVideoId;
      if (!videoId && this.prefs.audio.youtube?.defaultLinkId) {
        videoId = this.prefs.audio.youtube.defaultLinkId;
        const defaultLink = this.prefs.audio.youtube.savedLinks.find(l => l.id === videoId);
        if (defaultLink) {
           this.youtubePlayer.currentVideoId = videoId;
           this.youtubePlayer.currentVideoTitle = defaultLink.title;
        }
      }
      if (!videoId && this.prefs.audio.youtube?.savedLinks?.length > 0) {
        videoId = this.prefs.audio.youtube.savedLinks[0].id;
        const firstLink = this.prefs.audio.youtube.savedLinks[0];
        this.youtubePlayer.currentVideoId = videoId;
        this.youtubePlayer.currentVideoTitle = firstLink.title;
      }
      
      if (videoId) {
        playYouTubeAudio(videoId, this.prefs.audio.volume);
        this.youtubePlayer.isPlaying = true;
        const link = this.prefs.audio.youtube.savedLinks.find(l => l.id === videoId);
        if (link) link.playCount = (link.playCount || 0) + 1;
      } else {
        this.showToast('Pilih video YouTube terlebih dahulu', 'error', '⚠');
      }
  },

  toggleAudio() {
    if (!this.prefs.audio.enabled && this.session.isActive) {
      this.handleAudioPause();
    } else if (this.prefs.audio.enabled && this.session.isActive) {
      this.handleAudioStart();
    }
    this.savePrefs();
  },

  playYouTubeVideo(videoId, title = null) {
    if (!videoId) { this.showToast('Video ID tidak valid', 'error', '⚠'); return false; }
    this.youtubePlayer.currentVideoId = videoId;
    this.youtubePlayer.currentVideoTitle = title || 'YouTube Audio';
    this.youtubePlayer.error = null;

    if (this.prefs.audio.youtube?.savedLinks) {
      const link = this.prefs.audio.youtube.savedLinks.find(l => l.id === videoId);
      if (link) {
        link.playCount = (link.playCount || 0) + 1;
        if (!title && link.title) this.youtubePlayer.currentVideoTitle = link.title;
      }
    }

    const success = playYouTubeAudio(videoId, this.prefs.audio.volume);
    if (success) {
      this.youtubePlayer.isPlaying = true;
      if (this.prefs.audio.type !== 'youtube') {
        this.prefs.audio.type = 'youtube';
        if (this.session.isActive) stopNoise();
      }
      this.savePrefs();
    } else {
      this.showToast('Gagal memutar video', 'error', '⚠');
    }
    return success;
  },

  // ... (Sertakan method YouTube CRUD lainnya seperti addYouTubeLink, deleteYouTubeLink disini jika ingin lebih bersih, 
  //      tapi untuk saat ini yang di atas adalah core playernya)
};