class BadmintonApp {
  constructor() {
    // 타이머 상태 (코트별 1~4)
    this.timerRunning = [false, false, false, false];
    this.startTimes = [0, 0, 0, 0];
    this.elapsedTimes = [0, 0, 0, 0]; // 밀리초 단위
    this.timerIntervals = [null, null, null, null];

    // 드래그 상태 관리
    this.activeDragMagnet = null;
    this.dragStartPos = { x: 0, y: 0 };
    this.magnetStartPos = { x: 0, y: 0 };
    this.longPressTimeout = null;
    this.hasMovedSignificantly = false;

    // DOM 요소 캐싱
    this.boardContainer = document.getElementById('board-container');
    this.scaleWrapper = document.getElementById('scale-wrapper');
    this.nameInput = document.getElementById('name-input');
    this.addBtn = document.getElementById('add-btn');
    this.magnetLayer = document.getElementById('magnet-layer');
    this.trashZone = document.getElementById('trash-zone');
    this.courts = Array.from(document.querySelectorAll('.court-card'));
    
    // 존 카드 캐싱
    this.lessonZone = document.getElementById('lesson-zone');
    this.generalZone = document.getElementById('general-zone');
    this.inGameZone = document.getElementById('in-game-zone');
    
    // 대기열 및 레슨 슬롯 캐싱
    this.queueSlots = Array.from(document.querySelectorAll('.queue-slot'));
    this.lessonSlots = Array.from(document.querySelectorAll('.lesson-slot'));
    this.courtSelectionActive = false;
    this.matchingSlotIdx = -1;

    // 모달 관련 요소 캐싱
    this.editModal = document.getElementById('edit-modal');
    this.editNameInput = document.getElementById('edit-name-input');
    this.editCountInput = document.getElementById('edit-count-input');
    this.modalDeleteBtn = document.getElementById('modal-delete-btn');
    this.modalCancelBtn = document.getElementById('modal-cancel-btn');
    this.modalSaveBtn = document.getElementById('modal-save-btn');
    this.editCountMinus = document.getElementById('edit-count-minus');
    this.editCountPlus = document.getElementById('edit-count-plus');
    this.editingMagnet = null;

    this.init();
  }

  init() {
    // 1. 이벤트 바인딩
    this.addBtn.addEventListener('click', () => this.createMagnet());
    this.nameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        this.createMagnet();
      }
    });

    // 모달 이벤트 바인딩
    this.modalCancelBtn.addEventListener('click', () => this.closeEditModal());
    this.modalSaveBtn.addEventListener('click', () => this.saveEditModal());
    this.modalDeleteBtn.addEventListener('click', () => {
      if (this.editingMagnet) {
        if (confirm('이 자석 이름표를 삭제하시겠습니까?')) {
          if (this.editingMagnet.parentNode) {
            this.editingMagnet.parentNode.removeChild(this.editingMagnet);
          }
          this.closeEditModal();
          this.updateQueueState();
        }
      }
    });

    this.editCountMinus.addEventListener('click', () => {
      let val = parseInt(this.editCountInput.value, 10) || 0;
      if (val > 0) this.editCountInput.value = val - 1;
    });

    this.editCountPlus.addEventListener('click', () => {
      let val = parseInt(this.editCountInput.value, 10) || 0;
      this.editCountInput.value = val + 1;
    });

    this.editModal.addEventListener('click', (e) => {
      if (e.target === this.editModal) {
        this.closeEditModal();
      }
    });

    // 2. 화면 비율 스케일링 설정
    this.adjustScale();
    window.addEventListener('resize', () => this.adjustScale());

    // 3. 테스트용 초기 자석 생성
    this.createInitialMagnets();

    // 4. 서비스 워커 등록 (PWA 앱 설치 지원)
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js')
          .then(reg => console.log('ServiceWorker registered successfully:', reg.scope))
          .catch(err => console.log('ServiceWorker registration failed:', err));
      });
    }
  }

  adjustScale() {
    const windowWidth = window.innerWidth;
    const windowHeight = window.innerHeight;

    const scaleX = windowWidth / 1450;
    const scaleY = windowHeight / 900;
    
    const scale = Math.min(scaleX, scaleY);
    
    this.scaleWrapper.style.transform = `scale(${scale})`;
  }

  // 자석 생성
  createMagnet(name = '', color = '', matchCount = 0) {
    const magnetName = name ? name.trim() : this.nameInput.value.trim();
    if (!magnetName) {
      alert('이름을 입력해주세요.');
      return;
    }

    let magnetColor = color;
    if (!magnetColor) {
      const selectedRadio = document.querySelector('input[name="magnet-color"]:checked');
      magnetColor = selectedRadio ? selectedRadio.value : '#FFFFFF';
    }

    const textColor = ['#FFFFFF', '#FFCA3A'].includes(magnetColor) ? '#1e1e1e' : '#ffffff';

    const magnet = document.createElement('div');
    magnet.className = 'magnet';
    magnet.style.backgroundColor = magnetColor;
    magnet.style.color = textColor;
    magnet.style.borderColor = '#222222';
    
    // 데이터셋에 원래 이름과 경기 횟수 저장
    magnet.dataset.rawName = magnetName;
    magnet.dataset.matchCount = matchCount;

    const textSpan = document.createElement('span');
    magnet.appendChild(textSpan);
    this.updateMagnetDisplay(magnet);

    const delBtn = document.createElement('span');
    delBtn.className = 'magnet-del-btn';
    delBtn.innerHTML = '&times;';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openEditModal(magnet);
    });
    magnet.appendChild(delBtn);

    magnet.id = `magnet_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
    this.magnetLayer.appendChild(magnet);

    // 포인터 이벤트 바인딩
    magnet.addEventListener('pointerdown', (e) => this.onPointerDown(e, magnet));
    magnet.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.openEditModal(magnet);
    });
    magnet.addEventListener('dblclick', () => this.openEditModal(magnet));

    // 일반 대기석에 스냅 배치
    this.placeMagnetInGeneralZone(magnet);

    if (!name) {
      this.nameInput.value = '';
      this.nameInput.focus();
    }

    this.updateQueueState();
  }

  createInitialMagnets() {
    const samples = [
      { name: '홍길동', color: '#FF595E' },
      { name: '김철수', color: '#1982C4' },
      { name: '이영희', color: '#FF70A6' },
      { name: '박민수', color: '#8AC926' },
      { name: '최지우', color: '#FFFFFF' },
      { name: '정우성', color: '#FF595E' }
    ];
    samples.forEach(s => this.createMagnet(s.name, s.color));
  }

  getLocalRect(element) {
    const boardRect = this.boardContainer.getBoundingClientRect();
    const elemRect = element.getBoundingClientRect();
    const scale = boardRect.width / 1450;

    return {
      left: (elemRect.left - boardRect.left) / scale,
      top: (elemRect.top - boardRect.top) / scale,
      width: elemRect.width / scale,
      height: elemRect.height / scale,
      right: (elemRect.right - boardRect.left) / scale,
      bottom: (elemRect.bottom - boardRect.top) / scale
    };
  }

  // --- 그리드 스냅 배치 함수들 ---

  // 1. 일반 대기석 스냅 배치 (3열 그리드)
  placeMagnetInGeneralZone(magnet) {
    const zoneRect = this.getLocalRect(this.generalZone);
    const magnets = Array.from(this.magnetLayer.querySelectorAll('.magnet'));
    
    const occupied = new Set();
    magnets.forEach(m => {
      if (m === magnet) return;
      const mLeft = parseFloat(m.style.left);
      const mTop = parseFloat(m.style.top);
      
      if (mLeft >= zoneRect.left && mLeft <= zoneRect.right &&
          mTop >= zoneRect.top && mTop <= zoneRect.bottom) {
        const col = Math.max(0, Math.min(2, Math.round((mLeft - (zoneRect.left + 15)) / 115)));
        const row = Math.round((mTop - (zoneRect.top + 45)) / 35);
        occupied.add(`${col},${row}`);
      }
    });

    let col = 0, row = 0;
    while (occupied.has(`${col},${row}`)) {
      col++;
      if (col >= 3) {
        col = 0;
        row++;
      }
    }

    const targetX = zoneRect.left + 15 + col * 115;
    let targetY = zoneRect.top + 45 + row * 35;

    // 바닥 초과 시 겹침 정렬 방지
    if (targetY + 30 > zoneRect.bottom - 10) {
      targetY = zoneRect.top + 45 + (row % 10) * 15;
    }

    magnet.style.left = `${targetX}px`;
    magnet.style.top = `${targetY}px`;
  }

  // 2. 레슨 대기석 스냅 배치 (각 슬롯에 1명만 할당)
  placeMagnetInLessonSlot(magnet, targetSlotIdx) {
    const magnets = Array.from(this.magnetLayer.querySelectorAll('.magnet'));
    const occupiedSlots = {};

    magnets.forEach(m => {
      if (m === magnet) return;
      const cx = parseFloat(m.style.left) + 50;
      const cy = parseFloat(m.style.top) + 15;

      const lessonRect = this.getLocalRect(this.lessonZone);
      if (cx >= lessonRect.left && cx <= lessonRect.right && cy >= lessonRect.top && cy <= lessonRect.bottom) {
        this.lessonSlots.forEach((slot, idx) => {
          const sRect = this.getLocalRect(slot);
          if (cx >= sRect.left && cx <= sRect.right && cy >= sRect.top && cy <= sRect.bottom) {
            occupiedSlots[idx] = m;
          }
        });
      }
    });

    let slotIdx = targetSlotIdx;
    if (slotIdx in occupiedSlots) {
      slotIdx = -1;
      for (let k = 0; k < 20; k++) {
        if (!(k in occupiedSlots)) {
          slotIdx = k;
          break;
        }
      }
    }

    if (slotIdx !== -1) {
      const slot = this.lessonSlots[slotIdx];
      const slotRect = this.getLocalRect(slot);
      
      const targetX = slotRect.left + (slotRect.width - 100) / 2;
      const targetY = slotRect.top + (slotRect.height - 30) / 2;

      magnet.style.left = `${targetX}px`;
      magnet.style.top = `${targetY}px`;
    } else {
      this.placeMagnetInGeneralZone(magnet);
    }
  }

  // --- 드래그 & 드롭 구현 (Pointer Events) ---

  onPointerDown(e, magnet) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    this.activeDragMagnet = magnet;
    magnet.classList.add('dragging');
    this.trashZone.classList.add('active');

    try {
      magnet.setPointerCapture(e.pointerId);
    } catch (err) {}

    this.dragStartPos = { x: e.clientX, y: e.clientY };
    this.magnetStartPos = {
      x: parseFloat(magnet.style.left) || 0,
      y: parseFloat(magnet.style.top) || 0
    };

    this.hasMovedSignificantly = false;
    this.longPressTimeout = setTimeout(() => {
      if (!this.hasMovedSignificantly) {
        this.openEditModal(magnet);
        this.onPointerUp(e);
      }
    }, 800);

    this.onPointerMoveWrapper = (event) => this.onPointerMove(event);
    this.onPointerUpWrapper = (event) => this.onPointerUp(event);

    window.addEventListener('pointermove', this.onPointerMoveWrapper);
    window.addEventListener('pointerup', this.onPointerUpWrapper);
    window.addEventListener('pointercancel', this.onPointerUpWrapper);
  }

  onPointerMove(e) {
    if (!this.activeDragMagnet) return;

    const dist = Math.hypot(e.clientX - this.dragStartPos.x, e.clientY - this.dragStartPos.y);
    if (dist > 8) {
      this.hasMovedSignificantly = true;
      if (this.longPressTimeout) {
        clearTimeout(this.longPressTimeout);
        this.longPressTimeout = null;
      }
    }

    const boardRect = this.boardContainer.getBoundingClientRect();
    const scale = boardRect.width / 1450;

    const dx = (e.clientX - this.dragStartPos.x) / scale;
    const dy = (e.clientY - this.dragStartPos.y) / scale;

    let targetX = this.magnetStartPos.x + dx;
    let targetY = this.magnetStartPos.y + dy;

    targetX = Math.max(0, Math.min(1450 - 100, targetX));
    targetY = Math.max(65, Math.min(900 - 30, targetY)); 

    this.activeDragMagnet.style.left = `${targetX}px`;
    this.activeDragMagnet.style.top = `${targetY}px`;

    this.checkDragOverZones(targetX + 50, targetY + 15);
  }

  onPointerUp(e) {
    if (this.longPressTimeout) {
      clearTimeout(this.longPressTimeout);
      this.longPressTimeout = null;
    }

    if (!this.activeDragMagnet) return;

    const magnet = this.activeDragMagnet;
    magnet.classList.remove('dragging');
    this.trashZone.classList.remove('active');

    try {
      magnet.releasePointerCapture(e.pointerId);
    } catch (err) {}

    window.removeEventListener('pointermove', this.onPointerMoveWrapper);
    window.removeEventListener('pointerup', this.onPointerUpWrapper);
    window.removeEventListener('pointercancel', this.onPointerUpWrapper);

    const localX = parseFloat(magnet.style.left) + 50;
    const localY = parseFloat(magnet.style.top) + 15;

    this.handleDrop(magnet, localX, localY);

    if (magnet.parentNode) {
      this.updateQueueState();
      this.resolveOverlap(magnet);
    }

    this.activeDragMagnet = null;
    
    // 드래그 피드백 클래스 제거
    this.courts.forEach(c => c.classList.remove('drag-over'));
    this.lessonZone.classList.remove('drag-over');
    this.generalZone.classList.remove('drag-over');
    this.inGameZone.classList.remove('drag-over');
    this.queueSlots.forEach(s => s.classList.remove('drag-over'));
    this.lessonSlots.forEach(s => s.classList.remove('drag-over'));
    this.trashZone.classList.remove('drag-over');
  }

  checkDragOverZones(x, y) {
    // 1. 휴지통 체크
    const isTrashActive = this.trashZone.classList.contains('active');
    const checkTrashY = isTrashActive ? 820 : 910; 
    if (x >= 10 && x <= 880 && y >= checkTrashY && y <= checkTrashY + 70) {
      this.trashZone.classList.add('drag-over');
      return;
    } else {
      this.trashZone.classList.remove('drag-over');
    }

    // 2. 코트 체크
    let insideAnyZone = false;
    this.courts.forEach(court => {
      const rect = this.getLocalRect(court);
      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
        court.classList.add('drag-over');
        insideAnyZone = true;
      } else {
        court.classList.remove('drag-over');
      }
    });
    if (insideAnyZone) return;

    // 3. 인게임 대기열 슬롯 체크
    const inGameRect = this.getLocalRect(this.inGameZone);
    if (x >= inGameRect.left && x <= inGameRect.right && y >= inGameRect.top && y <= inGameRect.bottom) {
      this.inGameZone.classList.add('drag-over');
      this.queueSlots.forEach(slot => {
        const sRect = this.getLocalRect(slot);
        if (x >= sRect.left && x <= sRect.right && y >= sRect.top && y <= sRect.bottom) {
          slot.classList.add('drag-over');
        } else {
          slot.classList.remove('drag-over');
        }
      });
      return;
    } else {
      this.inGameZone.classList.remove('drag-over');
      this.queueSlots.forEach(s => s.classList.remove('drag-over'));
    }

    // 4. 레슨 대기열 슬롯 체크
    const lessonRect = this.getLocalRect(this.lessonZone);
    if (x >= lessonRect.left && x <= lessonRect.right && y >= lessonRect.top && y <= lessonRect.bottom) {
      this.lessonZone.classList.add('drag-over');
      this.lessonSlots.forEach(slot => {
        const sRect = this.getLocalRect(slot);
        if (x >= sRect.left && x <= sRect.right && y >= sRect.top && y <= sRect.bottom) {
          slot.classList.add('drag-over');
        } else {
          slot.classList.remove('drag-over');
        }
      });
      return;
    } else {
      this.lessonZone.classList.remove('drag-over');
      this.lessonSlots.forEach(s => s.classList.remove('drag-over'));
    }

    // 5. 일반 대기석 체크
    const generalRect = this.getLocalRect(this.generalZone);
    if (x >= generalRect.left && x <= generalRect.right && y >= generalRect.top && y <= generalRect.bottom) {
      this.generalZone.classList.add('drag-over');
      return;
    } else {
      this.generalZone.classList.remove('drag-over');
    }
  }

  handleDrop(magnet, x, y) {
    // 1. 휴지통 드롭
    const checkTrashY = 820; 
    if (x >= 10 && x <= 880 && y >= checkTrashY && y <= checkTrashY + 70) {
      this.confirmDelete(magnet);
      return;
    }

    // 2. 레슨 대기석 드롭
    const lessonRect = this.getLocalRect(this.lessonZone);
    if (x >= lessonRect.left && x <= lessonRect.right && y >= lessonRect.top && y <= lessonRect.bottom) {
      let targetSlotIdx = -1;
      this.lessonSlots.forEach((slot, idx) => {
        const sRect = this.getLocalRect(slot);
        if (x >= sRect.left && x <= sRect.right && y >= sRect.top && y <= sRect.bottom) {
          targetSlotIdx = idx;
        }
      });
      this.placeMagnetInLessonSlot(magnet, targetSlotIdx !== -1 ? targetSlotIdx : 0);
      return;
    }

    // 3. 인게임 대기열 구역 드롭
    const inGameRect = this.getLocalRect(this.inGameZone);
    if (x >= inGameRect.left && x <= inGameRect.right && y >= inGameRect.top && y <= inGameRect.bottom) {
      // updateQueueState에서 Y좌표에 맞춰 정밀 스냅 정렬 실행하므로 별도 이동 없음
      return;
    }

    // 4. 일반 대기석 드롭
    const generalRect = this.getLocalRect(this.generalZone);
    if (x >= generalRect.left && x <= generalRect.right && y >= generalRect.top && y <= generalRect.bottom) {
      this.placeMagnetInGeneralZone(magnet);
      return;
    }

    // 5. 코트 드롭 시 4분면 중심 스냅 이동
    for (let i = 0; i < 4; i++) {
      const courtElement = this.courts[i];
      const courtRect = this.getLocalRect(courtElement);
      if (x >= courtRect.left && x <= courtRect.right && y >= courtRect.top && y <= courtRect.bottom) {
        const courtW = courtRect.width;
        const courtH = courtRect.height;
        const leftX = courtRect.left + courtW * 0.25 - 50;
        const rightX = courtRect.left + courtW * 0.75 - 50;
        const topY = courtRect.top + courtH * 0.25 - 15;
        const bottomY = courtRect.top + courtH * 0.75 - 15;

        const targetX = x < courtRect.left + courtW / 2 ? leftX : rightX;
        const targetY = y < courtRect.top + courtRect.height / 2 ? topY : bottomY;

        magnet.style.left = `${targetX}px`;
        magnet.style.top = `${targetY}px`;
        return;
      }
    }
  }

  // 자석끼리 겹치지 않게 밀어내기 (일반 대기석 등에서 작용)
  resolveOverlap(magnet) {
    const magnetLeft = parseFloat(magnet.style.left);
    const magnetTop = parseFloat(magnet.style.top);
    const magnetWidth = 100;
    const magnetHeight = 30;

    const magnets = Array.from(this.magnetLayer.querySelectorAll('.magnet'));

    for (let other of magnets) {
      if (other === magnet) continue;

      const otherLeft = parseFloat(other.style.left);
      const otherTop = parseFloat(other.style.top);

      const otherCx = otherLeft + 50;
      const otherCy = otherTop + 15;
      const inGameRect = this.getLocalRect(this.inGameZone);
      const lessonRect = this.getLocalRect(this.lessonZone);

      // 인게임 대기열 및 레슨 대기열 안의 자석은 겹침 방지 밀어내기 예외 처리
      if ((otherCx >= inGameRect.left && otherCx <= inGameRect.right && otherCy >= inGameRect.top && otherCy <= inGameRect.bottom) ||
          (otherCx >= lessonRect.left && otherCx <= lessonRect.right && otherCy >= lessonRect.top && otherCy <= lessonRect.bottom)) {
        const currentCx = magnetLeft + 50;
        const currentCy = magnetTop + 15;
        if ((currentCx >= inGameRect.left && currentCx <= inGameRect.right && currentCy >= inGameRect.top && currentCy <= inGameRect.bottom) ||
            (currentCx >= lessonRect.left && currentCx <= lessonRect.right && currentCy >= lessonRect.top && currentCy <= lessonRect.bottom)) {
          continue;
        }
      }

      // 충돌 검사
      const overlapX = Math.max(0, Math.min(magnetLeft + magnetWidth, otherLeft + magnetWidth) - Math.max(magnetLeft, otherLeft));
      const overlapY = Math.max(0, Math.min(magnetTop + magnetHeight, otherTop + magnetHeight) - Math.max(magnetTop, otherTop));

      if (overlapX > 0 && overlapY > 0) {
        // 겹쳤다면 35px 아래로 밀어내기
        magnet.style.top = `${magnetTop + 35}px`;
        
        // 바닥을 벗어났다면 밀어내기 복귀
        if (parseFloat(magnet.style.top) + 30 > 900 - 10) {
          magnet.style.left = `${parseFloat(magnet.style.left) - 110}px`;
          magnet.style.top = `75px`;
          if (parseFloat(magnet.style.left) < 10) {
            magnet.style.left = `${inGameRect.left}px`;
          }
        }
        this.resolveOverlap(magnet);
        return;
      }
    }
  }

  // --- 인게임 대기열 2v2 정렬 & 코트 매칭 구현 ---

  updateQueueState() {
    const magnets = Array.from(this.magnetLayer.querySelectorAll('.magnet'));
    
    // 각 슬롯별(0~9) 배정할 자석 배열
    const slotAssignments = Array.from({ length: 10 }, () => []);

    // 각 자석이 어느 인게임 슬롯에 놓였는지 검사
    magnets.forEach(magnet => {
      const cx = parseFloat(magnet.style.left) + 50;
      const cy = parseFloat(magnet.style.top) + 15;

      const inGameRect = this.getLocalRect(this.inGameZone);
      if (cx >= inGameRect.left && cx <= inGameRect.right && cy >= inGameRect.top && cy <= inGameRect.bottom) {
        let matchedSlotIdx = -1;
        let minDist = 999999;
        
        this.queueSlots.forEach((slot, idx) => {
          const sRect = this.getLocalRect(slot);
          if (cx >= sRect.left - 15 && cx <= sRect.right + 15) {
            const slotCy = sRect.top + sRect.height / 2;
            const dist = Math.abs(cy - slotCy);
            // 피치의 절반인 33px 이내일 때 스냅 매칭
            if (dist < 33) {
              if (dist < minDist) {
                minDist = dist;
                matchedSlotIdx = idx;
              }
            }
          }
        });

        // 33px 이탈했지만 인게임 영역 안인 경우 비어있는 슬롯 자동 매치
        if (matchedSlotIdx === -1) {
          matchedSlotIdx = 0;
          for (let k = 0; k < 10; k++) {
            if (slotAssignments[k].length < 4) {
              matchedSlotIdx = k;
              break;
            }
          }
        }

        if (matchedSlotIdx !== -1) {
          slotAssignments[matchedSlotIdx].push(magnet);
        }
      }
    });

    // 각 슬롯별 2v2 정렬 스냅 배치
    slotAssignments.forEach((slotMagnets, slotIdx) => {
      // Y좌표 및 X좌표 정렬
      slotMagnets.sort((a, b) => {
        const ay = parseFloat(a.style.top);
        const by = parseFloat(b.style.top);
        if (Math.abs(ay - by) > 10) return ay - by;
        return parseFloat(a.style.left) - parseFloat(b.style.left);
      });

      const slot = this.queueSlots[slotIdx];
      const slotRect = this.getLocalRect(slot);

      // 슬롯 내 2v2 자석 오프셋 좌표 (번호와 매칭 버튼을 가리지 않도록 좌우 여백 부여)
      const offsets = [
        { dx: 35, dy: 4 },    // 좌상 (1)
        { dx: 35, dy: 34 },   // 좌하 (2)
        { dx: 145, dy: 4 },   // 우상 (3)
        { dx: 145, dy: 34 }   // 우하 (4)
      ];

      slotMagnets.forEach((magnet, index) => {
        if (index < 4) {
          const pos = offsets[index];
          magnet.style.left = `${slotRect.left + pos.dx}px`;
          magnet.style.top = `${slotRect.top + pos.dy}px`;
        } else {
          // 4명 초과분은 일반 대기석 방출
          this.placeMagnetInGeneralZone(magnet);
        }
      });
    });

    // 슬롯당 4명이 꽉 찬 경우에만 개별 매칭 화살표 활성화
    for (let i = 0; i < 10; i++) {
      const sMatchBtn = document.getElementById(`match-btn-${i}`);
      if (sMatchBtn) {
        if (slotAssignments[i].length === 4) {
          sMatchBtn.disabled = false;
        } else {
          sMatchBtn.disabled = true;
          if (this.courtSelectionActive && this.matchingSlotIdx === i) {
            this.exitCourtSelectionMode();
          }
        }
      }
    }
  }

  enterCourtSelectionForSlot(slotIdx) {
    if (this.courtSelectionActive) {
      const prevIdx = this.matchingSlotIdx;
      this.exitCourtSelectionMode();
      if (prevIdx === slotIdx) return;
    }

    this.courtSelectionActive = true;
    this.matchingSlotIdx = slotIdx;
    
    // 매칭 버튼 활성화 비주얼 변경 (❌ 취소)
    const slot = this.queueSlots[slotIdx];
    slot.classList.add('matching-active');
    
    const sMatchBtn = document.getElementById(`match-btn-${slotIdx}`);
    if (sMatchBtn) {
      sMatchBtn.textContent = '❌';
    }

    this.boardContainer.classList.add('court-selection-active');

    // 각 코트 선택 오버레이 텍스트 업데이트
    this.courts.forEach((court, idx) => {
      const selectBtnSpan = document.querySelector(`#court-select-btn-${idx} span`);
      if (selectBtnSpan) {
        selectBtnSpan.textContent = `(대기 ${slotIdx + 1}번 조 배정)`;
      }
    });
  }

  exitCourtSelectionMode() {
    this.courtSelectionActive = false;
    this.boardContainer.classList.remove('court-selection-active');

    // 모든 슬롯 매칭 비주얼 정상화
    this.queueSlots.forEach((slot, idx) => {
      slot.classList.remove('matching-active');
      const sMatchBtn = document.getElementById(`match-btn-${idx}`);
      if (sMatchBtn) {
        sMatchBtn.textContent = '➡️';
      }
    });

    this.matchingSlotIdx = -1;
  }

  assignQueueToCourt(courtIndex) {
    const targetSlotIdx = this.matchingSlotIdx;
    if (targetSlotIdx === -1) return;

    const magnets = Array.from(this.magnetLayer.querySelectorAll('.magnet'));
    
    // 매칭할 슬롯 내부의 자석 4개 식별
    const slot = this.queueSlots[targetSlotIdx];
    const slotRect = this.getLocalRect(slot);
    
    const assigned = magnets.filter(magnet => {
      const cx = parseFloat(magnet.style.left) + 50;
      const cy = parseFloat(magnet.style.top) + 15;
      return cx >= slotRect.left && cx <= slotRect.right && cy >= slotRect.top && cy <= slotRect.bottom;
    });

    // 2v2 위치 정렬
    assigned.sort((a, b) => {
      const ay = parseFloat(a.style.top);
      const by = parseFloat(b.style.top);
      if (Math.abs(ay - by) > 10) return ay - by;
      return parseFloat(a.style.left) - parseFloat(b.style.left);
    });

    if (assigned.length < 4) {
      alert(`선택한 ${targetSlotIdx + 1}번 대기열 조의 인원이 부족합니다.`);
      this.exitCourtSelectionMode();
      return;
    }

    const courtElement = this.courts[courtIndex];
    const courtRect = this.getLocalRect(courtElement);
    const courtW = courtRect.width;
    const courtH = courtRect.height;

    // 코트 4분면 스냅 중심 계산
    const leftX = courtRect.left + courtW * 0.25 - 50;
    const rightX = courtRect.left + courtW * 0.75 - 50;
    const topY = courtRect.top + courtH * 0.25 - 15;
    const bottomY = courtRect.top + courtH * 0.75 - 15;

    const layoutCoords = [
      { x: leftX, y: topY },     // 좌상
      { x: leftX, y: bottomY },  // 좌하
      { x: rightX, y: topY },    // 우상
      { x: rightX, y: bottomY }  // 우하
    ];

    assigned.forEach((magnet, index) => {
      magnet.style.left = `${layoutCoords[index].x}px`;
      magnet.style.top = `${layoutCoords[index].y}px`;
    });

    // 해당 코트 타이머 시작
    this.startTimer(courtIndex);

    // 선택 모드 종료
    this.exitCourtSelectionMode();

    // 대기열 큐 시프트 (선택 슬롯 뒤의 자석들 한 칸씩 앞으로 물리 이동)
    const shiftStart = targetSlotIdx + 1;
    for (let sIdx = shiftStart; sIdx < 10; sIdx++) {
      const slotCurrMagnets = [];
      const currSlot = this.queueSlots[sIdx];
      const currRect = this.getLocalRect(currSlot);
      
      magnets.forEach(magnet => {
        if (assigned.includes(magnet)) return;
        
        const cx = parseFloat(magnet.style.left) + 50;
        const cy = parseFloat(magnet.style.top) + 15;
        
        if (cx >= currRect.left && cx <= currRect.right && cy >= currRect.top && cy <= currRect.bottom) {
          slotCurrMagnets.push(magnet);
        }
      });
      
      const prevIdx = sIdx - 1;
      const prevSlot = this.queueSlots[prevIdx];
      const prevRect = this.getLocalRect(prevSlot);
      
      const dx = prevRect.left - currRect.left;
      const dy = prevRect.top - currRect.top;
      
      slotCurrMagnets.forEach(magnet => {
        magnet.style.left = `${parseFloat(magnet.style.left) + dx}px`;
        magnet.style.top = `${parseFloat(magnet.style.top) + dy}px`;
      });
    }

    // 최종 업데이트
    this.updateQueueState();
  }

  // --- 타이머 기능 구현 ---

  startTimer(courtIdx) {
    if (this.timerRunning[courtIdx]) return;

    this.timerRunning[courtIdx] = true;
    this.startTimes[courtIdx] = Date.now() - this.elapsedTimes[courtIdx];

    this.timerIntervals[courtIdx] = setInterval(() => {
      const elapsed = Date.now() - this.startTimes[courtIdx];
      const totalSeconds = Math.floor(elapsed / 1000);
      const mins = Math.floor(totalSeconds / 60);
      const secs = totalSeconds % 60;
      
      const label = document.getElementById(`timer-label-${courtIdx}`);
      if (label) {
        label.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      }
    }, 200);
  }

  stopTimer(courtIdx) {
    if (!this.timerRunning[courtIdx]) return;

    this.timerRunning[courtIdx] = false;
    clearInterval(this.timerIntervals[courtIdx]);
    this.elapsedTimes[courtIdx] = Date.now() - this.startTimes[courtIdx];
  }

  clearCourt(courtIdx) {
    // 경기가 5분 이상 진행되었는지 확인 (5분 = 300초 = 300000ms)
    const elapsed = this.timerRunning[courtIdx] ? (Date.now() - this.startTimes[courtIdx]) : this.elapsedTimes[courtIdx];
    const totalSeconds = Math.floor(elapsed / 1000);
    const playedFiveMinutes = totalSeconds >= 300;

    this.timerRunning[courtIdx] = false;
    if (this.timerIntervals[courtIdx]) {
      clearInterval(this.timerIntervals[courtIdx]);
    }
    this.elapsedTimes[courtIdx] = 0;
    
    const label = document.getElementById(`timer-label-${courtIdx}`);
    if (label) {
      label.textContent = '00:00';
    }

    const courtElement = this.courts[courtIdx];
    const courtRect = this.getLocalRect(courtElement);
    const magnets = Array.from(this.magnetLayer.querySelectorAll('.magnet'));
    
    const magnetsInCourt = magnets.filter(magnet => {
      const mLeft = parseFloat(magnet.style.left) + 50; 
      const mTop = parseFloat(magnet.style.top) + 15;   
      return mLeft >= courtRect.left && mLeft <= courtRect.right &&
             mTop >= courtRect.top && mTop <= courtRect.bottom;
    });

    magnetsInCourt.forEach((magnet) => {
      if (playedFiveMinutes) {
        // 경기 횟수 누적 카운트
        const count = parseInt(magnet.dataset.matchCount || 0, 10);
        magnet.dataset.matchCount = count + 1;
        this.updateMagnetDisplay(magnet);
      }
      this.placeMagnetInGeneralZone(magnet);
    });

    this.updateQueueState();
  }

  confirmDelete(magnet) {
    if (confirm('이 자석 이름표를 삭제하시겠습니까?')) {
      if (magnet.parentNode) {
        magnet.parentNode.removeChild(magnet);
      }
      this.updateQueueState();
    }
  }

  // --- 자석 정보 편집 모달 제어 ---

  openEditModal(magnet) {
    this.editingMagnet = magnet;
    this.editNameInput.value = magnet.dataset.rawName || '';
    this.editCountInput.value = magnet.dataset.matchCount || 0;
    
    // 색상 선택 라디오 매칭
    const color = magnet.style.backgroundColor;
    const hexColor = this.rgbToHex(color).toUpperCase();
    
    const radios = document.querySelectorAll('input[name="edit-magnet-color"]');
    radios.forEach(radio => {
      if (radio.value.toUpperCase() === hexColor) {
        radio.checked = true;
      } else {
        radio.checked = false;
      }
    });
    
    this.editModal.classList.add('active');
  }

  closeEditModal() {
    this.editingMagnet = null;
    this.editModal.classList.remove('active');
  }

  saveEditModal() {
    if (!this.editingMagnet) return;
    
    const newName = this.editNameInput.value.trim();
    if (!newName) {
      alert('이름을 입력해주세요.');
      return;
    }
    
    const newCount = parseInt(this.editCountInput.value, 10) || 0;
    
    const selectedRadio = document.querySelector('input[name="edit-magnet-color"]:checked');
    const newColor = selectedRadio ? selectedRadio.value : '#FFFFFF';
    
    // 정보 적용
    this.editingMagnet.dataset.rawName = newName;
    this.editingMagnet.dataset.matchCount = newCount;
    this.editingMagnet.style.backgroundColor = newColor;
    this.editingMagnet.style.color = ['#FFFFFF', '#FFCA3A'].includes(newColor) ? '#1e1e1e' : '#ffffff';
    
    this.updateMagnetDisplay(this.editingMagnet);
    this.closeEditModal();
    this.updateQueueState();
  }

  updateMagnetDisplay(magnet) {
    const textSpan = magnet.querySelector('span');
    const rawName = magnet.dataset.rawName || '';
    const matchCount = parseInt(magnet.dataset.matchCount || 0, 10);
    if (textSpan) {
      textSpan.textContent = `${rawName}(${matchCount})`;
    }
  }

  rgbToHex(rgb) {
    if (!rgb) return '#FFFFFF';
    if (rgb.startsWith('#')) return rgb;
    const matches = rgb.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/);
    if (!matches) return '#FFFFFF';
    const hex = (x) => ("0" + parseInt(x).toString(16)).slice(-2);
    return "#" + hex(matches[1]) + hex(matches[2]) + hex(matches[3]);
  }
}

// 자동 기동
let app;
document.addEventListener('DOMContentLoaded', () => {
  app = new BadmintonApp();
});
