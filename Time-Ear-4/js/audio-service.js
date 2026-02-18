// Paste ini di baris paling atas audio-service.js
window.youtubePlayerReady = false;
function onYouTubeIframeAPIReady() {
  window.youtubePlayerReady = true;
}


  // ═══════════════════════════════════
  //   WEB AUDIO SYSTEM (PRO QUALITY)
  // ═══════════════════════════════════
  var audioCtx = null;
  let noiseSource = null;
  let gainNode = null;
  let filterNode = null; 
  let stopTimeout = null;

  function initAudioContext() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
  }

  // Helper untuk memastikan AudioContext aktif (dipanggil oleh UI event)
  function resumeAudioEngine() {
    initAudioContext();
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }

  function playNoise(type, volume) {
    resumeAudioEngine();

    // Clear pending stop jika ada, agar tidak mematikan audio yang baru mau play
    if (stopTimeout) {
        clearTimeout(stopTimeout);
        stopTimeout = null;
    }

    initAudioContext();
    if (noiseSource) stopNoiseImmediate();

    const bufferSize = audioCtx.sampleRate * 4; 
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);

    if (type === 'brown') {
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + (0.02 * white)) / 1.02;
        lastOut = data[i];
        data[i] *= 3.5; 
      }
    } else {
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1); 
      }
    }

    noiseSource = audioCtx.createBufferSource();
    noiseSource.buffer = buffer;
    noiseSource.loop = true;

    filterNode = audioCtx.createBiquadFilter();
    gainNode = audioCtx.createGain();

    if (type === 'white') {
      filterNode.type = 'lowpass';
      filterNode.frequency.value = 1200; 
      filterNode.Q.value = 0.5; 
      
      gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
      gainNode.gain.linearRampToValueAtTime((volume / 100) * 0.15, audioCtx.currentTime + 1);
    } else {
      filterNode.type = 'lowpass';
      filterNode.frequency.value = 400; 
      
      gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
      gainNode.gain.linearRampToValueAtTime(volume / 100, audioCtx.currentTime + 1);
    }

    noiseSource.connect(filterNode);
    filterNode.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    noiseSource.start();
  }

  function stopNoise() {
    if (gainNode && audioCtx) {
      // Smooth fade out
      gainNode.gain.cancelScheduledValues(audioCtx.currentTime);
      gainNode.gain.setValueAtTime(gainNode.gain.value, audioCtx.currentTime);
      gainNode.gain.linearRampToValueAtTime(0, audioCtx.currentTime + 0.5);
    }
    
    // Simpan timeout ID agar bisa dicancel jika play ditekan cepat
    if (stopTimeout) clearTimeout(stopTimeout);
    stopTimeout = setTimeout(() => {
        stopNoiseImmediate();
        stopTimeout = null;
    }, 550);
  }
  function stopNoiseImmediate() {
    try { 
      if (noiseSource) { 
      noiseSource.stop(); 
      noiseSource.disconnect();
      noiseSource = null; 
      }
      if (filterNode) { filterNode.disconnect(); filterNode = null; }
      if (gainNode) { gainNode.disconnect(); gainNode = null; }
    } catch(e) {}
  }

  function setNoiseVolume(vol) {
    if (gainNode && audioCtx) {
      const currentType = document.querySelector('.audio-select') ? document.querySelector('.audio-select').value : 'brown';
      const multiplier = currentType === 'white' ? 0.15 : 1.0;
      gainNode.gain.setTargetAtTime((vol / 100) * multiplier, audioCtx.currentTime, 0.1);
    }
  }

  // ═══════════════════════════════════
  //   YOUTUBE AUDIO SYSTEM
  // ═══════════════════════════════════
  let youtubePlayerInstance = null;
  let youtubePlayerReady = false;
  let youtubeCurrentVideoId = null;

  // Check if YouTube API is ready (callback sets window.youtubePlayerReady)
  function checkYouTubeAPIReady() {
    if (typeof YT !== 'undefined' && YT.Player) {
      youtubePlayerReady = true;
      return true;
    }
    if (window.youtubePlayerReady) {
      youtubePlayerReady = true;
      return true;
    }
    return false;
  }

  // Extract video ID from various YouTube URL formats
  function extractYouTubeVideoId(url) {
    if (!url || typeof url !== 'string') return null;
    
    // Remove whitespace
    url = url.trim();
    
    // Patterns untuk berbagai format YouTube URL
    const patterns = [
      /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/v\/|youtube\.com\/watch\?.*&v=)([a-zA-Z0-9_-]{11})/,
      /^([a-zA-Z0-9_-]{11})$/ // Direct video ID
    ];

    for (const pattern of patterns) {
      const match = url.match(pattern);
      if (match && match[1]) {
        return match[1];
      }
    }

    return null;
  }

  // Validate YouTube URL
  function validateYouTubeUrl(url) {
    const videoId = extractYouTubeVideoId(url);
    return {
      isValid: videoId !== null,
      videoId: videoId,
      error: videoId ? null : 'Format URL tidak valid. Contoh: https://youtube.com/watch?v=VIDEO_ID'
    };
  }

  // Initialize YouTube player
  function initYouTubePlayer(videoId, containerId = 'youtube-player-container', onReady = null, onError = null) {
    // Cleanup existing player
    if (youtubePlayerInstance) {
      try {
        youtubePlayerInstance.destroy();
      } catch (e) {
        console.warn('Error destroying YouTube player:', e);
      }
      youtubePlayerInstance = null;
    }

    // Ensure container exists
    let container = document.getElementById(containerId);
    if (!container) {
      container = document.createElement('div');
      container.id = containerId;
      container.style.cssText = 'position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none;';
      document.body.appendChild(container);
    }

    // Wait for API to be ready
    if (!checkYouTubeAPIReady()) {
      setTimeout(() => initYouTubePlayer(videoId, containerId, onReady, onError), 100);
      return;
    }

    try {
      youtubePlayerInstance = new YT.Player(containerId, {
        videoId: videoId,
        playerVars: {
          autoplay: 0,
          controls: 0,
          disablekb: 1,
          enablejsapi: 1,
          origin: window.location.origin, // PENTING: Mencegah error origin policy
          fs: 0,
          iv_load_policy: 3,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
          loop: 1,
          playlist: videoId
        },
        events: {
          
            onReady: function(event) {
            youtubeCurrentVideoId = videoId;
            // SWEET SPOT: Paksa buffer ke HD720 untuk mendapatkan bitrate audio terbaik (128-192kbps)
            // tanpa membuang bandwidth untuk video 1080p/4K yang tidak terlihat.
            event.target.setPlaybackQuality('hd720'); 
            
            if (onReady) onReady(event);
          },

          onError: function(event) {
            let errorMsg = 'Video tidak dapat dimuat';
            if (event.data === 2) {
              errorMsg = 'URL tidak valid';
            } else if (event.data === 5) {
              errorMsg = 'HTML5 player error';
            } else if (event.data === 100) {
              errorMsg = 'Video tidak ditemukan atau dihapus';
            } else if (event.data === 101 || event.data === 150) {
              errorMsg = 'Video tidak dapat diputar di embed player';
            }
            if (onError) onError(errorMsg, event.data);
          },
          onStateChange: function(event) {
            // Re-enforce kualitas saat video mulai buffering atau playing
            if (event.data === YT.PlayerState.BUFFERING || event.data === YT.PlayerState.PLAYING) {
               const q = event.target.getPlaybackQuality();
               if (q !== 'hd720' && q !== 'hd1080') {
                  event.target.setPlaybackQuality('hd720');
               }
            }
          }
        }
      });
    } catch (error) {
      console.error('Error initializing YouTube player:', error);
      if (onError) onError('Gagal memuat YouTube player', null);
    }
  }

  // Play YouTube audio
  function playYouTubeAudio(videoId, volume = 50) {
    if (!videoId) {
      console.warn('No video ID provided');
      return false;
    }

    // If player exists but different video, reinitialize
    if (youtubePlayerInstance && youtubeCurrentVideoId !== videoId) {
      initYouTubePlayer(videoId, 'youtube-player-container', 
        (event) => {
          event.target.setVolume(volume);
          event.target.playVideo();
        },
        (error) => {
          console.error('YouTube playback error:', error);
        }
      );
      return true;
    }

    // If player doesn't exist, initialize it
    if (!youtubePlayerInstance) {
      initYouTubePlayer(videoId, 'youtube-player-container',
        (event) => {
          event.target.setVolume(volume);
          event.target.playVideo();
        },
        (error) => {
          console.error('YouTube playback error:', error);
        }
      );
      return true;
    }

    // Player exists, just play
    try {
      youtubePlayerInstance.setVolume(volume);
      youtubePlayerInstance.playVideo();
      return true;
    } catch (error) {
      console.error('Error playing YouTube video:', error);
      return false;
    }
  }

  // Pause YouTube audio
  function pauseYouTubeAudio() {
    if (youtubePlayerInstance) {
      try {
        youtubePlayerInstance.pauseVideo();
        return true;
      } catch (error) {
        console.error('Error pausing YouTube video:', error);
        return false;
      }
    }
    return false;
  }

  // Stop YouTube audio
  function stopYouTubeAudio() {
    if (youtubePlayerInstance) {
      try {
        youtubePlayerInstance.stopVideo();
        return true;
      } catch (error) {
        console.error('Error stopping YouTube video:', error);
        return false;
      }
    }
    return false;
  }

  // Set YouTube volume
  function setYouTubeVolume(volume) {
    if (youtubePlayerInstance) {
      try {
        // YouTube volume range: 0-100
        const youtubeVolume = Math.max(0, Math.min(100, volume));
        youtubePlayerInstance.setVolume(youtubeVolume);
        return true;
      } catch (error) {
        console.error('Error setting YouTube volume:', error);
        return false;
      }
    }
    return false;
  }

  // Get YouTube player state
  function getYouTubePlayerState() {
    if (!youtubePlayerInstance) return null;
    try {
      return {
        isReady: youtubePlayerInstance.getPlayerState() !== undefined,
        isPlaying: youtubePlayerInstance.getPlayerState() === YT.PlayerState.PLAYING,
        currentTime: youtubePlayerInstance.getCurrentTime(),
        duration: youtubePlayerInstance.getDuration(),
        volume: youtubePlayerInstance.getVolume()
      };
    } catch (error) {
      return null;
    }
  }

  // Cleanup YouTube player
  function cleanupYouTubePlayer() {
    if (youtubePlayerInstance) {
      try {
        youtubePlayerInstance.stopVideo();
        youtubePlayerInstance.destroy();
      } catch (e) {
        console.warn('Error cleaning up YouTube player:', e);
      }
      youtubePlayerInstance = null;
      youtubeCurrentVideoId = null;
    }
  }