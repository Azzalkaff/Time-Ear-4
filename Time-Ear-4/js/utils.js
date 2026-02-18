// ═══════════════════════════════════
//   CORE UTILITIES & LOGIC LIBRARY
// ═══════════════════════════════════

// 1. GENERIC HELPERS
function generateUUID() {
  return ([1e7]+-1e3+-4e3+-8e3+-1e11).replace(/[018]/g, c =>
    (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
}

function getStorage() {
  try {
    const raw = localStorage.getItem('flowforge_v1');
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function setStorage(data) {
  try { 
    localStorage.setItem('flowforge_v1', JSON.stringify(data)); 
  } catch (error) {
    if (error.name === 'QuotaExceededError' || error.code === 22) {
      // Simple cleanup strategy: remove old sessions
      const currentData = getStorage();
      if (currentData?.sessions && currentData.sessions.length > 50) {
        currentData.sessions = currentData.sessions.slice(-50);
        localStorage.setItem('flowforge_v1', JSON.stringify(currentData));
        return;
      }
      throw new Error('Storage penuh. Hapus beberapa data lama.');
    }
    throw error;
  }
}

function defaultData() {
  return {
    version: 'v1',
    user: {
      id: generateUUID(),
      preferences: {
        theme: 'dark',
        typography: 'minimalist',
        motion: 'normal',
        audio: { 
          enabled: true, 
          volume: 60, 
          type: 'brown',
          youtube: { savedLinks: [], defaultLinkId: null }
        }, 
        sessionGoalMinutes: 25,
      },
      stats: { totalSessions: 0, totalMinutes: 0, totalXP: 0, currentStreak: 0 }
    },
    missions: [], sessions: [], tasks: [], receipts: []
  };
}

// 2. VISUALIZATION MATH (BENTO GRID)
const FlowMath = {
  // Menghitung Bezier Curve untuk garis penghubung
  calculateBezierPath(startX, startY, endX, endY) {
    const cp1x = startX;
    const cp1y = startY + (endY - startY) * 0.5;
    const cp2x = endX;
    const cp2y = endY - (endY - startY) * 0.5;
    return `M ${startX} ${startY} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${endX} ${endY}`;
  },

  // Generate warna konsisten berdasarkan string (Hashing)
  getCategoryColor(category) {
    const palette = {
      'Dev':      '#BB86FC', 'Design':   '#FFB74D',
      'Learning': '#03DAC6', 'Work':     '#80CBC4',
      'Umum':     '#9E9E9E',
    };
    if (palette[category]) return palette[category];
    
    let hash = 0;
    for (let i = 0; i < category.length; i++) hash = category.charCodeAt(i) + ((hash << 5) - hash);
    
    const hue = Math.abs(hash) % 360;
    return `hsl(${hue}, 70%, 65%)`;
  },

  // Logika kalkulasi posisi melingkar yang dipisah dari UI
  calculateAutoArrange(tasks, panX, panY, viewWidth, viewHeight) {
    const centerX = viewWidth / 2;
    const centerY = viewHeight / 2;
    const radius = 150;
    const count = tasks.length;
    
    tasks.forEach((t, i) => {
        const angle = (i / count) * 2 * Math.PI;
        t.x = centerX + radius * Math.cos(angle) - panX;
        t.y = centerY + radius * Math.sin(angle) - panY;
    });
    return { pan: { x: 0, y: 0 } };
  }
};

// 2.5 YOUTUBE DATA LOGIC
const YouTubeAPI = {
  async fetchVideoInfo(videoId) {
    try {
      const response = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`);
      if (!response.ok) throw new Error('Failed to fetch video info');
      const data = await response.json();
      return { title: data.title, thumbnail: data.thumbnail_url, duration: null };
    } catch (error) {
      console.warn('Error fetching video info:', error);
      return { title: 'YouTube Video', thumbnail: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`, duration: null };
    }
  }
};

// 3. BUSINESS LOGIC (TASK PARSING)
const TaskLogic = {
  parse(input) {
    let task = {
      id:                generateUUID(),
      text:              input,
      category:          null,
      priority:          'normal',
      estimatedDuration: null,
      dueDate:           null,
      createdAt:         new Date().toISOString(),
      completedAt:       null,
    };

    // Extract #Category
    const catMatch = input.match(/#(\w+)/);
    if (catMatch) {
      task.category = catMatch[1];
      task.text = task.text.replace(catMatch[0], '').trim();
    }

    // Extract Priority
    if (input.includes('⚡') || input.includes('!urgent') || input.includes('!high')) {
      task.priority = 'high';
      task.text = task.text.replace(/⚡|!urgent|!high/g, '').trim();
    }

    // Extract Duration (e.g. 15m, 1h)
    const durMatch = input.match(/(\d+)(m|h)\b/);
    if (durMatch) {
      const v = parseInt(durMatch[1]);
      task.estimatedDuration = durMatch[2] === 'h' ? v * 60 : v;
      task.text = task.text.replace(durMatch[0], '').trim();
    }

    // Extract Due Date
    if (input.includes('!tomorrow')) {
      task.dueDate = new Date(Date.now() + 86400000).toISOString().split('T')[0];
      task.text = task.text.replace('!tomorrow', '').trim();
    }

    if (!task.category) task.category = 'Umum';
    return task;
  }
};

// 3.5 DATE FORMATTING
const DateUtils = {
  formatTime(iso) {
    if (!iso) return '';
    return new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  },
  formatDateTime(iso) {
    if (!iso) return '';
    return new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
};

// 4. GAMIFICATION & FORMATTING
const SessionUtils = {
  calculateXP(durationSeconds) {
    const minutes = durationSeconds / 60;
    return Math.min(100, Math.round(minutes / 0.3));
  },

  getFocusLevel(durationMinutes) {
    if (durationMinutes < 20) return 'SUSTAINED';
    if (durationMinutes < 45) return 'DEEP';
    return 'EPIC';
  },

  getTimerOffset(sessionMode, elapsedSeconds, targetMinutes, prefsGoalMinutes) {
    const circ = 2 * Math.PI * 95;
    if (sessionMode === 'target') {
        const totalSeconds = targetMinutes * 60;
        const progress = Math.min(elapsedSeconds / totalSeconds, 1);
        return circ * progress;
    } else {
        const goal = prefsGoalMinutes * 60;
        const progress = Math.min(elapsedSeconds / goal, 1);
        return circ * (1 - progress); 
    }
  },
  
  formatElapsed(secs) {
    const m = String(Math.floor(secs / 60)).padStart(2, '0');
    const s = String(secs % 60).padStart(2, '0');
    return `${m}:${s}`;
  }
};

