const canvasModule = {
  // State
  pan: { x: 0, y: 0 },
  isDraggingCanvas: false,
  dragData: { targetId: null, startX: 0, startY: 0, initialNodeX: 0, initialNodeY: 0 },
  isLinkMode: false,
  linkingState: { sourceId: null, mouseX: 0, mouseY: 0 },
  
  // Computed (dalam bentuk Getter agar bisa di-spread)
  // Fix: Diubah jadi Method agar reaktif saat di-spread ke Alpine component
  getActiveTasks() { 
      return this.tasks.filter(t => !t.completedAt); 
  },
  
  getTasksByCategory() {
    const grouped = {};
    // Gunakan this.getActiveTasks() karena sekarang sudah jadi method
    this.getActiveTasks().forEach(t => {
      const c = t.category || 'Umum';
      if (!grouped[c]) grouped[c] = [];
      grouped[c].push(t);
    });
    return Object.entries(grouped);
  },

  getUniqueCategories() {
     const cats = new Set(this.getActiveTasks().map(t => t.category).filter(c => c && c !== 'Umum'));
     return Array.from(cats);
  },

  // ─── METHODS ───

  parseTaskInput(input) {
    // Ekstrak tags (contoh: "Belajar coding #dev #prioritas")
    const tags = (input.match(/#[\w-]+/g) || []).map(t => t.replace('#', ''));
    const cleanText = input.replace(/#[\w-]+/g, '').trim();
    
    return {
      id: generateUUID(),
      text: cleanText || 'Tugas Baru',
      category: tags[0] || 'Umum', // Tag pertama jadi kategori
      tags: tags,
      createdAt: new Date().toISOString(),
      completedAt: null,
      parentId: null
    };
  },

  addNode() {
    const input = this.taskInput.trim();
    if (!input) return;
    
    let task = this.parseTaskInput(input);
    task.x = (window.innerWidth / 2) - this.pan.x + (Math.random() * 60 - 30);
    task.y = (window.innerHeight / 2) - this.pan.y + (Math.random() * 60 - 30);
    
    if (task.category && task.category !== 'Umum') {
        const parentNode = this.tasks.find(t => t.isCategoryNode && t.text === task.category);
        if (parentNode) {
            task.parentId = parentNode.id;
        } else {
            const newParent = {
                id: generateUUID(), text: task.category, category: 'Meta',
                isCategoryNode: true, x: task.x - 50, y: task.y - 50,
                createdAt: new Date().toISOString(), parentId: null 
            };
            this.tasks.push(newParent);
            task.parentId = newParent.id;
        }
    } else {
        task.parentId = null; 
    }
    
    this.tasks.push(task);
    this.taskInput = ''; // Reset input
    this.saveTasks();
    this.showToast('Ide ditambahkan', 'success', '💡');

    // UX Desktop Enhancement: Auto-refocus ke input setelah klik tombol add
    // Menggunakan $nextTick karena DOM update Alpine bersifat asinkron
    this.$nextTick(() => {
        if (this.$refs.bentoInput) {
            this.$refs.bentoInput.focus();
        }
    });
  },

  startPan(e) {
     if (e.target.closest('.mind-node') || e.target.closest('.bento-toolbar')) return;
     this.isDraggingCanvas = true;
     this.dragData.startX = e.clientX - this.pan.x;
     this.dragData.startY = e.clientY - this.pan.y;
  },

  startDragNode(e, task) {
     if (this.isLinkMode) return;
     this.dragData.targetId = task.id;
     this.dragData.startX = e.clientX;
     this.dragData.startY = e.clientY;
     this.dragData.initialNodeX = task.x;
     this.dragData.initialNodeY = task.y;
  },

  handleCanvasMove(e) {
     if (this.isDraggingCanvas) {
        this.pan.x = e.clientX - this.dragData.startX;
        this.pan.y = e.clientY - this.dragData.startY;
        return;
     }
     if (this.dragData.targetId) {
        const dx = e.clientX - this.dragData.startX;
        const dy = e.clientY - this.dragData.startY;
        const task = this.tasks.find(t => t.id === this.dragData.targetId);
        if (task) {
           task.x = this.dragData.initialNodeX + dx;
           task.y = this.dragData.initialNodeY + dy;
        }
     }
     if (this.linkingState.sourceId) {
         const rect = this.$refs.canvas.getBoundingClientRect();
         this.linkingState.mouseX = e.clientX - rect.left;
         this.linkingState.mouseY = e.clientY - rect.top;
     }
  },

  endDrag() {
     if (this.dragData.targetId) this.saveTasks();
     this.isDraggingCanvas = false;
     this.dragData.targetId = null;
  },
  
  toggleLinkMode() {
     this.isLinkMode = !this.isLinkMode;
     this.linkingState.sourceId = null;
     this.showToast(this.isLinkMode ? 'Mode Penghubung: Klik Parent lalu Child' : 'Mode Normal', 'info');
  },

  // Aksesibilitas: Keyboard Control untuk Node
  handleNodeKeydown(e, task) {
    // 1. Movement (Arrow Keys)
    const step = e.shiftKey ? 50 : 10; // Shift untuk gerak cepat
    let moved = false;

    switch(e.key) {
      case 'ArrowUp':    task.y -= step; moved = true; break;
      case 'ArrowDown':  task.y += step; moved = true; break;
      case 'ArrowLeft':  task.x -= step; moved = true; break;
      case 'ArrowRight': task.x += step; moved = true; break;
      
      // 2. Actions
      case 'Delete':
      case 'Backspace':
        this.deleteTask(task.id);
        break;
      
      case 'Enter':
      case ' ': // Space
        e.preventDefault(); // Mencegah scroll page
        this.handleNodeClick(task);
        break;
    }

    if (moved) {
      e.preventDefault(); // Mencegah scroll page saat menggeser node
      this.saveTasks();   // Auto-save posisi baru
    }
  },

  handleNodeClick(task) {
     if (this.isLinkMode) {
         if (!this.linkingState.sourceId) {
             this.linkingState.sourceId = task.id;
             this.showToast('Pilih node tujuan...', 'info');
         } else {
             if (this.linkingState.sourceId === task.id) return;
             task.parentId = this.linkingState.sourceId;
             this.saveTasks();
             this.linkingState.sourceId = null;
             this.isLinkMode = false;
             this.showToast('Terhubung!', 'success', '🔗');
         }
         return;
     }
  },

  autoArrange() {
      const result = FlowMath.calculateAutoArrange(this.getActiveTasks(), this.pan.x, this.pan.y, window.innerWidth, window.innerHeight);
      this.pan = result.pan;
      this.saveTasks();
  },
  
  deleteTask(id) {
    const idx = this.tasks.findIndex(t => t.id === id);
    if (idx === -1) return; 
    const [deleted] = this.tasks.splice(idx, 1);
    this.saveTasks();
    this.showToast('Task dihapus', 'undo', '↶', 6000, () => {
      if (idx >= this.tasks.length) this.tasks.push(deleted);
      else this.tasks.splice(idx, 0, deleted);
      this.saveTasks();
    });
  },

  saveTasks() {
    const data = getStorage() || defaultData();
    data.tasks = this.tasks;
    setStorage(data);
  }
};