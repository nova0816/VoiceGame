/**
 * Neural Maze - Cyberpunk Game Engine
 * Handles maze generation, canvas rendering, game state, audio synthesis, and input.
 */

class NeuralGameEngine {
    constructor() {
        this.canvas = null;
        this.ctx = null;
        
        // Game configuration
        this.level = 1;
        this.gridSize = 8; // Starting size (8x8)
        this.maxLevel = 5;
        this.cells = [];
        this.player = { x: 0, y: 0 };
        this.destination = { x: 0, y: 0 };
        
        // Stats
        this.moves = 0;
        this.startTime = null;
        this.elapsedTime = 0;
        this.timerInterval = null;
        
        // Audio & State
        this.soundEnabled = true;
        this.keyboardEnabled = true;
        this.gameState = 'WELCOME'; // WELCOME, PLAYING, VICTORY, ERROR
        this.audioCtx = null;
        this.isTicking = false;
        
        // iPad Swipe Controls
        this.touchStart = { x: 0, y: 0 };
        this.swipeThreshold = 30; // Min pixels to register a swipe

        // Expanded cartoon game states
        this.facing = 'down';
        this.digCharges = 1;
        this.cloverBoost = 0;
        this.gates = [];
        this.hintPath = null;
        this.hintExpiry = 0;
        this.wiggleExpiry = 0;
        this.jumpAnimation = null;
        this.digAnimation = null;
        this.tickleExpiry = 0;
        this.activeAuxiliaryCommands = [];
        this.version = "1.1.8";
    }


    /**
     * Start the application and request microphone permissions
     */
    async init() {
        console.log("BUNNY_RUN ENGINE LOADED: v" + this.version);
        this.canvas = document.getElementById('game-canvas');
        this.ctx = this.canvas.getContext('2d');
        
        this.setupWindowListeners();
        this.setupUIListeners();
        
        // Render initial screen empty frame
        this.resizeCanvas();
        this.drawEmptyGrid();
    }

    /**
     * Continuous frame loop for animations (pulsing elements)
     */
    tick() {
        if (this.gameState === 'WELCOME' || this.gameState === 'ERROR') {
            this.isTicking = false;
            return;
        }
        this.render();
        requestAnimationFrame(() => this.tick());
    }

    /**
     * Setup responsive window scaling
     */
    setupWindowListeners() {
        window.addEventListener('resize', () => {
            this.resizeCanvas();
            this.render();
        });
        
        // Handle iOS orientation changes
        window.addEventListener('orientationchange', () => {
            setTimeout(() => {
                this.resizeCanvas();
                this.render();
            }, 200);
        });
    }

    /**
     * Map UI element button click handlers
     */
    setupUIListeners() {
        const btnStart = document.getElementById('btn-start');
        const btnNext = document.getElementById('btn-next-level');
        const btnReset = document.getElementById('btn-reset-level');
        const btnReconnect = document.getElementById('btn-reconnect');
        
        const toggleAudio = document.getElementById('toggle-audio');
        const toggleKeyboard = document.getElementById('toggle-keyboard');

        // Main game click to request user-gesture activated audio APIs (iPad compatible)
        btnStart.addEventListener('click', async () => {
            this.playClickSound();
            await this.establishNeuralLink();
        });

        btnNext.addEventListener('click', () => {
            this.playClickSound();
            this.nextLevel();
        });

        btnReset.addEventListener('click', () => {
            this.playClickSound();
            this.resetLevel();
        });

        const btnToggleMic = document.getElementById('btn-toggle-mic');
        if (btnToggleMic) {
            btnToggleMic.addEventListener('click', () => {
                this.playClickSound();
                this.toggleMicPause();
            });
        }

        const btnBypass = document.getElementById('btn-bypass-error');

        btnReconnect.addEventListener('click', async () => {
            this.playClickSound();
            await this.establishNeuralLink();
        });

        btnBypass.addEventListener('click', () => {
            this.playClickSound();
            document.getElementById('generic-error-overlay').classList.remove('active');
            
            // Allow playing via manual inputs
            this.gameState = 'PLAYING';
            this.startLevel();
        });

        // Settings toggles
        toggleAudio.addEventListener('change', (e) => {
            this.soundEnabled = e.target.checked;
        });

        toggleKeyboard.addEventListener('change', (e) => {
            this.keyboardEnabled = e.target.checked;
        });

        // Setup backup keyboard listeners
        window.addEventListener('keydown', (e) => {
            if (!this.keyboardEnabled || this.gameState !== 'PLAYING') return;
            
            let command = null;
            switch (e.key) {
                case 'ArrowUp':
                case 'w':
                case 'W':
                    command = 'up';
                    break;
                case 'ArrowDown':
                case 's':
                case 'S':
                    command = 'down';
                    break;
                case 'ArrowLeft':
                case 'a':
                case 'A':
                    command = 'left';
                    break;
                case 'ArrowRight':
                case 'd':
                case 'D':
                    command = 'right';
                    break;
            }

            if (command) {
                e.preventDefault();
                this.processMoveCommand(command);
            }
        });

        // Setup touch swipe swipe gestures for iPad compatibility
        this.canvas.addEventListener('touchstart', (e) => {
            if (this.gameState !== 'PLAYING') return;
            const touch = e.touches[0];
            this.touchStart = { x: touch.clientX, y: touch.clientY };
        }, { passive: true });

        this.canvas.addEventListener('touchend', (e) => {
            if (this.gameState !== 'PLAYING') return;
            const touch = e.changedTouches[0];
            const diffX = touch.clientX - this.touchStart.x;
            const diffY = touch.clientY - this.touchStart.y;

            // Determine if horizontal or vertical swipe was larger
            if (Math.abs(diffX) > Math.abs(diffY)) {
                // Horizontal
                if (Math.abs(diffX) > this.swipeThreshold) {
                    const cmd = diffX > 0 ? 'right' : 'left';
                    this.processMoveCommand(cmd);
                }
            } else {
                // Vertical
                if (Math.abs(diffY) > this.swipeThreshold) {
                    const cmd = diffY > 0 ? 'down' : 'up';
                    this.processMoveCommand(cmd);
                }
            }
        }, { passive: true });
    }

    /**
     * Instantiate Web Audio Context & speech connection
     */
    async establishNeuralLink() {
        document.getElementById('header-status-dot').className = 'status-dot yellow';
        document.getElementById('header-status-text').innerText = 'LINKING_NEURONS...';

        try {
            // Instantiate AudioContext on user gesture
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            this.audioCtx = new AudioContextClass();
            
            // Connect to speech controller
            window.SpeechController.setAudioContext(this.audioCtx);
            
            // Initialize voice commands callback
            const success = window.SpeechController.init(
                (cmd) => this.processMoveCommand(cmd),
                (text, color) => this.updateSpeechStatusUI(text, color),
                (errMsg) => this.handleSystemError(errMsg)
            );

            if (success) {
                // Hide welcome, show game layout
                document.getElementById('welcome-screen').classList.remove('active');
                document.getElementById('game-screen').classList.add('active');
                
                // Hide any visible errors
                document.getElementById('generic-error-overlay').classList.remove('active');
                
                // Start listening
                window.SpeechController.start();
                
                this.gameState = 'PLAYING';
                this.level = 1;
                this.gridSize = 8;
                this.startLevel();
            }
        } catch (e) {
            console.error('Initialization error:', e);
            this.handleSystemError('Could not initialize audio systems: ' + e.message);
        }
    }

    /**
     * Update level parameters and generate a new maze grid
     */
    startLevel() {
        this.moves = 0;
        this.elapsedTime = 0;
        this.player = { x: 0, y: 0 };
        this.destination = { x: this.gridSize - 1, y: this.gridSize - 1 };
        
        // Reset cartoon parameters
        this.facing = 'down';
        
        // Reset mic pause state on new level if it was paused
        if (window.SpeechController && window.SpeechController.isSpeechInitialized && window.SpeechController.paused) {
            window.SpeechController.start();
            const btn = document.getElementById('btn-toggle-mic');
            if (btn) {
                btn.innerHTML = '<span>PAUSE LISTENING</span>';
                btn.style.background = '#e53935';
                btn.style.borderColor = '#d32f2f';
                btn.style.boxShadow = '0 2px 8px rgba(229, 57, 53, 0.2)';
            }
        }
        
        // Randomly select 3 auxiliary commands
        const auxPool = ['dig', 'eat', 'wiggle', 'water', 'scare', 'plant', 'tickle'];
        this.activeAuxiliaryCommands = [];
        const poolCopy = [...auxPool];
        for (let i = 0; i < 3; i++) {
            const idx = Math.floor(Math.random() * poolCopy.length);
            this.activeAuxiliaryCommands.push(poolCopy.splice(idx, 1)[0]);
        }
        this.rebuildCommandPanel();

        this.digCharges = this.activeAuxiliaryCommands.includes('dig') ? 1 : 0;
        this.cloverBoost = 0;
        this.gates = [];
        this.hintPath = null;
        this.hintExpiry = 0;
        this.wiggleExpiry = 0;
        this.tickleExpiry = 0;
        this.jumpAnimation = null;
        this.digAnimation = null;

        // Generate procedural maze
        this.generateMaze();

        
        // Reset timers
        if (this.timerInterval) clearInterval(this.timerInterval);
        this.startTime = Date.now();
        this.timerInterval = setInterval(() => {
            this.elapsedTime = (Date.now() - this.startTime) / 1000;
            this.updateStatsUI();
        }, 100);

        this.updateStatsUI();
        this.resizeCanvas();
        this.render();

        // Start continuous visual loop for neon animations if not already ticking
        if (!this.isTicking) {
            this.isTicking = true;
            this.tick();
        }

        document.getElementById('header-status-dot').className = 'status-dot green';
        document.getElementById('header-status-text').innerText = `SYS_ACTIVE // GRID_${this.gridSize}x${this.gridSize} // V${this.version}`;
    }

    rebuildCommandPanel() {
        const container = document.querySelector('.cmd-validators');
        if (!container) return;

        const items = [
            { id: 'led-up', label: 'GO UP' },
            { id: 'led-down', label: 'GO DOWN' },
            { id: 'led-left', label: 'GO LEFT' },
            { id: 'led-right', label: 'GO RIGHT' },
            { id: 'led-jump', label: 'JUMP OVER' },
            { id: 'led-open', label: 'OPEN DOOR' },
            { id: 'led-sniff', label: 'SNIFF CARROT' }
        ];

        this.activeAuxiliaryCommands.forEach(cmd => {
            if (cmd === 'dig') items.push({ id: 'led-dig', label: 'DIG HOLE' });
            else if (cmd === 'eat') items.push({ id: 'led-eat', label: 'EAT CLOVER' });
            else if (cmd === 'wiggle') items.push({ id: 'led-wiggle', label: 'WIGGLE EARS' });
            else if (cmd === 'water') items.push({ id: 'led-water', label: 'WATER FLOWER' });
            else if (cmd === 'scare') items.push({ id: 'led-scare', label: 'SCARE BIRD' });
            else if (cmd === 'plant') items.push({ id: 'led-plant', label: 'PLANT SEED' });
            else if (cmd === 'tickle') items.push({ id: 'led-tickle', label: 'TICKLE BUNNY' });
        });

        container.innerHTML = items.map(item => `<div class="cmd-led" id="${item.id}"><span>${item.label}</span></div>`).join('');
    }

    /**
     * Restart current level
     */
    resetLevel() {
        this.startLevel();
    }

    toggleMicPause() {
        if (this.gameState !== 'PLAYING') return;
        const btn = document.getElementById('btn-toggle-mic');
        if (!btn) return;
        
        if (window.SpeechController.paused) {
            window.SpeechController.start();
            btn.innerHTML = '<span>PAUSE LISTENING</span>';
            btn.style.background = '#e53935';
            btn.style.borderColor = '#d32f2f';
            btn.style.boxShadow = '0 2px 8px rgba(229, 57, 53, 0.2)';
        } else {
            window.SpeechController.pause();
            btn.innerHTML = '<span>RESUME LISTENING</span>';
            btn.style.background = '#4caf50';
            btn.style.borderColor = '#388e3c';
            btn.style.boxShadow = '0 2px 8px rgba(76, 175, 80, 0.2)';
        }
    }

    /**
     * Progress to next level with increased difficulty
     */
    nextLevel() {
        document.getElementById('victory-overlay').classList.remove('active');
        this.level++;
        
        // Grid size is permanently locked to 8x8 for cartoon simplicity
        this.gridSize = 8;
        
        this.gameState = 'PLAYING';
        this.startLevel();
    }

    /**
     * Grid Wall collision detection and player translation
     */
    processMoveCommand(command) {
        if (this.gameState !== 'PLAYING') return;

        // Flash LED command indicators
        this.flashLedIndicator(command);

        const currentCell = this.cells[this.player.y][this.player.x];
        let moved = false;

        // Directional movement keys mapping to facing direction
        let targetX = this.player.x;
        let targetY = this.player.y;
        let wallBlocked = false;

        switch (command) {
            case 'up':
                this.facing = 'up';
                if (!currentCell.walls.top) {
                    targetY--;
                } else {
                    wallBlocked = true;
                }
                break;
            case 'down':
                this.facing = 'down';
                if (!currentCell.walls.bottom) {
                    targetY++;
                } else {
                    wallBlocked = true;
                }
                break;
            case 'left':
                this.facing = 'left';
                if (!currentCell.walls.left) {
                    targetX--;
                } else {
                    wallBlocked = true;
                }
                break;
            case 'right':
                this.facing = 'right';
                if (!currentCell.walls.right) {
                    targetX++;
                } else {
                    wallBlocked = true;
                }
                break;

            case 'jump':
                // Check all 4 directions around the rabbit for an adjacent puddle.
                // Prioritize checking in the current facing direction first, then other directions.
                const directionsCheckOrder = [this.facing];
                ['up', 'down', 'left', 'right'].forEach(d => {
                    if (!directionsCheckOrder.includes(d)) {
                        directionsCheckOrder.push(d);
                    }
                });

                let jumpSuccess = false;
                for (const d of directionsCheckOrder) {
                    let puddleX = this.player.x;
                    let puddleY = this.player.y;
                    let landX = this.player.x;
                    let landY = this.player.y;

                    if (d === 'up') {
                        puddleY = this.player.y - 1;
                        landY = this.player.y - 2;
                    } else if (d === 'down') {
                        puddleY = this.player.y + 1;
                        landY = this.player.y + 2;
                    } else if (d === 'left') {
                        puddleX = this.player.x - 1;
                        landX = this.player.x - 2;
                    } else if (d === 'right') {
                        puddleX = this.player.x + 1;
                        landX = this.player.x + 2;
                    }

                    // Verify boundaries
                    if (puddleX >= 0 && puddleX < this.gridSize && puddleY >= 0 && puddleY < this.gridSize &&
                        landX >= 0 && landX < this.gridSize && landY >= 0 && landY < this.gridSize) {
                        
                        const puddleCell = this.cells[puddleY][puddleX];
                        if (puddleCell.puddle) {
                            // Check if path is clear of walls
                            let pathClear = false;
                            if (d === 'up') {
                                pathClear = !this.cells[this.player.y][this.player.x].walls.top && !puddleCell.walls.top;
                            } else if (d === 'down') {
                                pathClear = !this.cells[this.player.y][this.player.x].walls.bottom && !puddleCell.walls.bottom;
                            } else if (d === 'left') {
                                pathClear = !this.cells[this.player.y][this.player.x].walls.left && !puddleCell.walls.left;
                            } else if (d === 'right') {
                                pathClear = !this.cells[this.player.y][this.player.x].walls.right && !puddleCell.walls.right;
                            }

                            if (pathClear) {
                                this.facing = d; // Face the direction of the jump
                                this.jumpAnimation = {
                                    startX: this.player.x,
                                    startY: this.player.y,
                                    progress: 0
                                };
                                this.player.x = landX;
                                this.player.y = landY;
                                targetX = landX;
                                targetY = landY;
                                moved = true;
                                this.playJumpSound();
                                jumpSuccess = true;
                                break; // exit directions loop
                            }
                        }
                    }
                }

                if (!jumpSuccess) {
                    wallBlocked = true;
                }
                break;


            case 'open':
                let gate = null;
                const gr = this.player.y;
                const gc = this.player.x;
                
                if (this.facing === 'up' && gr > 0) {
                    gate = this.gates.find(g => !g.open && ((g.r1 === gr && g.c1 === gc && g.r2 === gr - 1 && g.c2 === gc) || (g.r1 === gr - 1 && g.c1 === gc && g.r2 === gr && g.c2 === gc)));
                } else if (this.facing === 'down' && gr < this.gridSize - 1) {
                    gate = this.gates.find(g => !g.open && ((g.r1 === gr && g.c1 === gc && g.r2 === gr + 1 && g.c2 === gc) || (g.r1 === gr + 1 && g.c1 === gc && g.r2 === gr && g.c2 === gc)));
                } else if (this.facing === 'left' && gc > 0) {
                    gate = this.gates.find(g => !g.open && ((g.r1 === gr && g.c1 === gc && g.r2 === gr && g.c2 === gc - 1) || (g.r1 === gr && g.c1 === gc - 1 && g.r2 === gr && g.c2 === gc)));
                } else if (this.facing === 'right' && gc < this.gridSize - 1) {
                    gate = this.gates.find(g => !g.open && ((g.r1 === gr && g.c1 === gc && g.r2 === gr && g.c2 === gc + 1) || (g.r1 === gr && g.c1 === gc + 1 && g.r2 === gr && g.c2 === gc)));
                }
                
                if (gate) {
                    gate.open = true;
                    const cell1 = this.cells[gate.r1][gate.c1];
                    const cell2 = this.cells[gate.r2][gate.c2];
                    if (gate.type === 'right') {
                        cell1.walls.right = false;
                        cell2.walls.left = false;
                    } else {
                        cell1.walls.bottom = false;
                        cell2.walls.top = false;
                    }
                    this.playGateOpenSound();
                    moved = true;
                } else {
                    wallBlocked = true;
                }
                break;

            case 'dig':
                if (this.digCharges > 0) {
                    const dr = this.player.y;
                    const dc = this.player.x;
                    let wallExists = false;
                    let targetR = dr;
                    let targetC = dc;
                    
                    if (this.facing === 'up' && dr > 0 && this.cells[dr][dc].walls.top) {
                        wallExists = true;
                        targetR = dr - 1;
                    } else if (this.facing === 'down' && dr < this.gridSize - 1 && this.cells[dr][dc].walls.bottom) {
                        wallExists = true;
                        targetR = dr + 1;
                    } else if (this.facing === 'left' && dc > 0 && this.cells[dr][dc].walls.left) {
                        wallExists = true;
                        targetC = dc - 1;
                    } else if (this.facing === 'right' && dc < this.gridSize - 1 && this.cells[dr][dc].walls.right) {
                        wallExists = true;
                        targetC = dc + 1;
                    }
                    
                    if (wallExists) {
                        const cell1 = this.cells[dr][dc];
                        const cell2 = this.cells[targetR][targetC];
                        
                        if (this.facing === 'up') {
                            cell1.walls.top = false;
                            cell2.walls.bottom = false;
                        } else if (this.facing === 'down') {
                            cell1.walls.bottom = false;
                            cell2.walls.top = false;
                        } else if (this.facing === 'left') {
                            cell1.walls.left = false;
                            cell2.walls.right = false;
                        } else if (this.facing === 'right') {
                            cell1.walls.right = false;
                            cell2.walls.left = false;
                        }
                        
                        this.player.x = targetC;
                        this.player.y = targetR;
                        targetX = targetC;
                        targetY = targetR;
                        this.digCharges--;
                        moved = true;
                        
                        this.digAnimation = {
                            x: targetC,
                            y: targetR,
                            expiry: Date.now() + 1000
                        };
                        this.playDigSound();
                    } else {
                        wallBlocked = true;
                    }
                } else {
                    wallBlocked = true;
                }
                break;

            case 'eat':
                const cell = this.cells[this.player.y][this.player.x];
                if (cell.clover) {
                    cell.clover = false;
                    this.cloverBoost = 5;
                    moved = true;
                    this.playEatSound();
                } else {
                    wallBlocked = true;
                }
                break;

            case 'sniff':
                this.runBFSPathfinder();
                this.hintExpiry = Date.now() + 2500;
                moved = true;
                this.playSniffSound();
                break;

            case 'wiggle':
                this.wiggleExpiry = Date.now() + 1000;
                moved = true;
                this.playWiggleSound();
                break;

            case 'water':
                let flowerCell = null;
                const fr = this.player.y;
                const fc = this.player.x;
                
                if (this.facing === 'up' && fr > 0) flowerCell = this.cells[fr - 1][fc];
                else if (this.facing === 'down' && fr < this.gridSize - 1) flowerCell = this.cells[fr + 1][fc];
                else if (this.facing === 'left' && fc > 0) flowerCell = this.cells[fr][fc - 1];
                else if (this.facing === 'right' && fc < this.gridSize - 1) flowerCell = this.cells[fr][fc + 1];
                
                if (flowerCell && flowerCell.flower === 'dry') {
                    flowerCell.flower = 'bloomed';
                    this.playWaterSound();
                    moved = true;
                } else {
                    wallBlocked = true;
                }
                break;

            case 'scare':
                let birdCell = null;
                const br = this.player.y;
                const bc = this.player.x;
                
                if (this.facing === 'up' && br > 0) birdCell = this.cells[br - 1][bc];
                else if (this.facing === 'down' && br < this.gridSize - 1) birdCell = this.cells[br + 1][bc];
                else if (this.facing === 'left' && bc > 0) birdCell = this.cells[br][bc - 1];
                else if (this.facing === 'right' && bc < this.gridSize - 1) birdCell = this.cells[br][bc + 1];
                
                if (birdCell && birdCell.bird) {
                    birdCell.bird = false;
                    this.playScareSound();
                    moved = true;
                } else {
                    wallBlocked = true;
                }
                break;

            case 'plant':
                let seedCell = null;
                const sr = this.player.y;
                const sc = this.player.x;
                
                if (this.facing === 'up' && sr > 0) seedCell = this.cells[sr - 1][sc];
                else if (this.facing === 'down' && sr < this.gridSize - 1) seedCell = this.cells[sr + 1][sc];
                else if (this.facing === 'left' && sc > 0) seedCell = this.cells[sr][sc - 1];
                else if (this.facing === 'right' && sc < this.gridSize - 1) seedCell = this.cells[sr][sc + 1];
                
                if (seedCell && seedCell.seed === 'soil') {
                    seedCell.seed = 'grown';
                    this.playPlantSound();
                    moved = true;
                } else {
                    wallBlocked = true;
                }
                break;

            case 'tickle':
                this.tickleExpiry = Date.now() + 1000;
                this.playTickleSound();
                moved = true;
                break;
        }

        if (targetX !== this.player.x || targetY !== this.player.y) {
            const targetCell = this.cells[targetY][targetX];
            if (targetCell.puddle || targetCell.bird || targetCell.flower === 'dry' || targetCell.seed === 'soil') {
                wallBlocked = true;
            } else {
                this.player.x = targetX;
                this.player.y = targetY;
                moved = true;
            }
        }

        if (moved) {
            this.moves++;
            if (['up', 'down', 'left', 'right'].includes(command)) {
                this.playMoveSound();
                if (this.cloverBoost > 0) {
                    this.cloverBoost--;
                }
            }
            
            // Check victory condition
            if (this.player.x === this.destination.x && this.player.y === this.destination.y) {
                this.triggerVictory();
            } else {
                this.render();
            }
        } else if (wallBlocked) {
            this.playWallBuzzSound();
        }
        this.updateStatsUI();
    }


    /**
     * Level completed handler
     */
    triggerVictory() {
        this.gameState = 'VICTORY';
        if (this.timerInterval) clearInterval(this.timerInterval);
        
        this.playVictoryArpeggio();

        // Display results overlay
        document.getElementById('win-time').innerText = `${this.elapsedTime.toFixed(1)}s`;
        document.getElementById('win-moves').innerText = this.moves;
        document.getElementById('victory-overlay').classList.add('active');

        // Draw final frame
        this.render();
    }

    /**
     * UI speech feedback display
     */
    updateSpeechStatusUI(text, colorClass) {
        const statusEl = document.getElementById('voice-status-text');
        if (statusEl) {
            statusEl.innerText = text;
            statusEl.className = 'voice-indicator-text ' + colorClass;
        }
    }

    /**
     * Graceful fallback when permissions fail or browsers are incompatible
     */
    handleSystemError(message) {
        this.gameState = 'ERROR';
        if (this.timerInterval) clearInterval(this.timerInterval);
        window.SpeechController.stop();

        document.getElementById('header-status-dot').className = 'status-dot red';
        document.getElementById('header-status-text').innerText = `LINK_DISCONNECTED // V${this.version}`;

        document.getElementById('error-message').innerText = message;
        document.getElementById('welcome-screen').classList.remove('active');
        document.getElementById('game-screen').classList.add('active');
        document.getElementById('generic-error-overlay').classList.add('active');
    }

    /**
     * Flash HUD neon indicators when voice direction words are recognized
     */
    flashLedIndicator(command) {
        let ledId = command;
        let displayText = command.toUpperCase().replace('_', ' ');
        if (command === 'jump') {
            displayText = 'JUMP OVER';
        } else if (command === 'water') {
            displayText = 'WATER FLOWER';
        } else if (command === 'scare') {
            displayText = 'SCARE BIRD';
        } else if (command === 'plant') {
            displayText = 'PLANT SEED';
        } else if (command === 'tickle') {
            displayText = 'TICKLE BUNNY';
        } else if (command === 'dig') {
            displayText = 'DIG HOLE';
        } else if (command === 'eat') {
            displayText = 'EAT CLOVER';
        } else if (command === 'wiggle') {
            displayText = 'WIGGLE EARS';
        } else if (command === 'open') {
            displayText = 'OPEN DOOR';
        } else if (command === 'sniff') {
            displayText = 'SNIFF CARROT';
        }
        const led = document.getElementById(`led-${ledId.replace('_', '-')}`);
        const textVal = document.getElementById('last-voice-cmd');
        if (textVal) {
            textVal.innerText = displayText;
        }
        if (led) {
            led.classList.add('active');
            setTimeout(() => led.classList.remove('active'), 400);
        }
    }


    /**
     * Updates text stats panel details
     */
    updateStatsUI() {
        document.getElementById('stat-level').innerText = String(this.level).padStart(2, '0');
        
        const mins = Math.floor(this.elapsedTime / 60);
        const secs = Math.floor(this.elapsedTime % 60);
        document.getElementById('stat-time').innerText = 
            `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
            
        document.getElementById('stat-moves').innerText = this.moves;
        
        // Custom cartoon stats update
        const tunEl = document.getElementById('stat-tunnels');
        if (tunEl) tunEl.innerText = this.digCharges;
        
        const bstEl = document.getElementById('stat-boost');
        if (bstEl) bstEl.innerText = this.cloverBoost > 0 ? `${this.cloverBoost} MV` : 'OFF';
    }


    /**
     * Maze generation: DFS recursive backtracker algorithm
     */
    generateMaze() {
        const rows = this.gridSize;
        const cols = this.gridSize;
        
        // Initialize grid cells
        this.cells = [];
        for (let r = 0; r < rows; r++) {
            const row = [];
            for (let c = 0; c < cols; c++) {
                row.push({
                    r, c,
                    visited: false,
                    walls: { top: true, right: true, bottom: true, left: true },
                    puddle: false,
                    clover: false,
                    gateTop: false,
                    gateBottom: false,
                    gateLeft: false,
                    gateRight: false,
                    flower: false,
                    bird: false,
                    seed: false
                });
            }
            this.cells.push(row);
        }

        const stack = [];
        const startCell = this.cells[0][0];
        startCell.visited = true;
        stack.push(startCell);

        while (stack.length > 0) {
            const current = stack[stack.length - 1];
            const neighbors = this.getUnvisitedNeighbors(current, rows, cols);

            if (neighbors.length > 0) {
                // Select a random neighbor to tunnel into
                const next = neighbors[Math.floor(Math.random() * neighbors.length)];
                this.removeWallBetween(current, next);
                next.visited = true;
                stack.push(next);
            } else {
                stack.pop();
            }
        }

        // Place 2 muddy puddles (ensuring both opposite sides are clean, walkable, and not blocked by walls or other puddles)
        let placedPuddles = 0;
        let attempts = 0;
        while (placedPuddles < 2 && attempts < 150) {
            attempts++;
            const r = Math.floor(Math.random() * rows);
            const c = Math.floor(Math.random() * cols);
            
            // Don't place on start or destination
            if ((r === 0 && c === 0) || (r === rows - 1 && c === cols - 1)) continue;
            if (this.cells[r][c].puddle || this.cells[r][c].clover) continue;

            const cell = this.cells[r][c];

            // Clean vertical jump segment: open top/bottom, neighbors aren't puddles or gates
            const verticalClear = (r > 0 && r < rows - 1) && 
                                  !cell.walls.top && !cell.walls.bottom && 
                                  !cell.gateTop && !cell.gateBottom &&
                                  !this.cells[r - 1][c].puddle && !this.cells[r + 1][c].puddle;

            // Clean horizontal jump segment: open left/right, neighbors aren't puddles or gates
            const horizontalClear = (c > 0 && c < cols - 1) && 
                                    !cell.walls.left && !cell.walls.right && 
                                    !cell.gateLeft && !cell.gateRight &&
                                    !this.cells[r][c - 1].puddle && !this.cells[r][c + 1].puddle;

            // To prevent a soft-lock where a player approaches a puddle but is blocked from jumping over it by a fence wall,
            // we check which directions the puddle cell is accessible from. If accessible horizontally (no wall left OR no wall right),
            // it must be completely clear horizontally (horizontalClear). If accessible vertically (no wall top OR no wall bottom),
            // it must be completely clear vertically (verticalClear).
            const openHorizontal = !cell.walls.left || !cell.walls.right;
            const openVertical = !cell.walls.top || !cell.walls.bottom;

            const isHorizontalSafe = !openHorizontal || horizontalClear;
            const isVerticalSafe = !openVertical || verticalClear;

            // Place puddle only if it is clear in at least one direction, and completely safe in any accessible directions
            if ((verticalClear || horizontalClear) && isHorizontalSafe && isVerticalSafe) {
                this.cells[r][c].puddle = true;
                placedPuddles++;
            }
        }

        // Place 2 clovers if 'eat' is active
        if (this.activeAuxiliaryCommands.includes('eat')) {
            let placedClovers = 0;
            let attempts = 0;
            while (placedClovers < 2 && attempts < 100) {
                attempts++;
                const r = Math.floor(Math.random() * rows);
                const c = Math.floor(Math.random() * cols);
                if ((r === 0 && c === 0) || (r === rows - 1 && c === cols - 1)) continue;
                if (!this.cells[r][c].puddle && !this.cells[r][c].clover) {
                    this.cells[r][c].clover = true;
                    placedClovers++;
                }
            }
        }

        const getEmptyCell = () => {
            let attempts = 0;
            while (attempts < 100) {
                attempts++;
                const r = Math.floor(Math.random() * rows);
                const c = Math.floor(Math.random() * cols);
                if ((r === 0 && c === 0) || (r === rows - 1 && c === cols - 1)) continue;
                const cell = this.cells[r][c];
                if (!cell.puddle && !cell.clover && !cell.bird && !cell.flower && !cell.seed) {
                    const hasGate = cell.gateTop || cell.gateBottom || cell.gateLeft || cell.gateRight;
                    if (!hasGate) {
                        return cell;
                    }
                }
            }
            return null;
        };

        if (this.activeAuxiliaryCommands.includes('water')) {
            const cell = getEmptyCell();
            if (cell) cell.flower = 'dry';
        }
        if (this.activeAuxiliaryCommands.includes('scare')) {
            const cell = getEmptyCell();
            if (cell) cell.bird = true;
        }
        if (this.activeAuxiliaryCommands.includes('plant')) {
            const cell = getEmptyCell();
            if (cell) cell.seed = 'soil';
        }

        // Place 2 gates by converting existing closed inner walls into gates
        const closedWalls = [];
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const cell = this.cells[r][c];
                if (c < cols - 1 && cell.walls.right) {
                    closedWalls.push({ r1: r, c1: c, r2: r, c2: c + 1, type: 'right' });
                }
                if (r < rows - 1 && cell.walls.bottom) {
                    closedWalls.push({ r1: r, c1: c, r2: r + 1, c2: c, type: 'bottom' });
                }
            }
        }

        this.gates = [];
        if (closedWalls.length > 0) {
            const count = Math.min(2, closedWalls.length);
            for (let i = 0; i < count; i++) {
                const idx = Math.floor(Math.random() * closedWalls.length);
                const wall = closedWalls.splice(idx, 1)[0];
                
                const cell1 = this.cells[wall.r1][wall.c1];
                const cell2 = this.cells[wall.r2][wall.c2];
                
                if (wall.type === 'right') {
                    cell1.gateRight = true;
                    cell2.gateLeft = true;
                } else {
                    cell1.gateBottom = true;
                    cell2.gateTop = true;
                }
                
                this.gates.push({
                    r1: wall.r1, c1: wall.c1,
                    r2: wall.r2, c2: wall.c2,
                    type: wall.type,
                    open: false
                });
            }
        }
    }


    getUnvisitedNeighbors(cell, maxRows, maxCols) {
        const neighbors = [];
        const { r, c } = cell;

        if (r > 0 && !this.cells[r - 1][c].visited) neighbors.push(this.cells[r - 1][c]); // Top
        if (r < maxRows - 1 && !this.cells[r + 1][c].visited) neighbors.push(this.cells[r + 1][c]); // Bottom
        if (c > 0 && !this.cells[r][c - 1].visited) neighbors.push(this.cells[r][c - 1]); // Left
        if (c < maxCols - 1 && !this.cells[r][c + 1].visited) neighbors.push(this.cells[r][c + 1]); // Right

        return neighbors;
    }

    removeWallBetween(c1, c2) {
        if (c1.r === c2.r) {
            // Horizontal relation
            if (c1.c < c2.c) {
                c1.walls.right = false;
                c2.walls.left = false;
            } else {
                c1.walls.left = false;
                c2.walls.right = false;
            }
        } else {
            // Vertical relation
            if (c1.r < c2.r) {
                c1.walls.bottom = false;
                c2.walls.top = false;
            } else {
                c1.walls.top = false;
                c2.walls.bottom = false;
            }
        }
    }

    /**
     * Scale canvas grid to fit device screens (iPad/mobile) without distortion
     */
    resizeCanvas() {
        const wrapper = this.canvas.parentNode;
        const width = wrapper.clientWidth;
        const height = wrapper.clientHeight;
        
        // Ensure square aspect ratio
        const size = Math.min(width, height);
        this.canvas.width = size;
        this.canvas.height = size;
    }

    /**
     * Draw static empty cyber grid during connection phase
     */
    drawEmptyGrid() {
        const size = this.canvas.width;
        if (size <= 0) return; // Prevent division by zero and infinite loops!

        this.ctx.clearRect(0, 0, size, size);
        this.ctx.strokeStyle = 'rgba(0, 240, 255, 0.1)';
        this.ctx.lineWidth = 1;
        const step = size / 8;
        
        for (let i = 0; i <= size; i += step) {
            // Horizontal lines
            this.ctx.beginPath();
            this.ctx.moveTo(0, i);
            this.ctx.lineTo(size, i);
            this.ctx.stroke();
            // Vertical lines
            this.ctx.beginPath();
            this.ctx.moveTo(i, 0);
            this.ctx.lineTo(i, size);
            this.ctx.stroke();
        }
    }

    /**
     * Main Game Render loop (Draws glowing grid paths, walls, players, and destinations)
     */
    render() {
        if (this.cells.length === 0) return;
        
        // Update jump animation progress
        if (this.jumpAnimation) {
            this.jumpAnimation.progress += 0.08;
            if (this.jumpAnimation.progress >= 1.0) {
                this.jumpAnimation = null;
            }
        }

        const size = this.canvas.width;
        const cellSize = size / this.gridSize;
        const ctx = this.ctx;
        
        ctx.clearRect(0, 0, size, size);

        // 1. Draw checkered grass lawn
        for (let r = 0; r < this.gridSize; r++) {
            for (let c = 0; c < this.gridSize; c++) {
                ctx.fillStyle = ((r + c) % 2 === 0) ? '#a2e88b' : '#91df79';
                ctx.fillRect(c * cellSize, r * cellSize, cellSize, cellSize);
                
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
                ctx.lineWidth = 1;
                ctx.strokeRect(c * cellSize, r * cellSize, cellSize, cellSize);
            }
        }

        // 2. Draw Muddy Puddles
        for (let r = 0; r < this.gridSize; r++) {
            for (let c = 0; c < this.gridSize; c++) {
                const cell = this.cells[r][c];
                if (cell.puddle) {
                    const px = c * cellSize + cellSize / 2;
                    const py = r * cellSize + cellSize / 2;
                    const pr = cellSize * 0.35;
                    
                    ctx.fillStyle = '#8d6e63';
                    ctx.beginPath();
                    ctx.ellipse(px, py, pr, pr * 0.7, 0.1, 0, Math.PI * 2);
                    ctx.fill();
                    
                    ctx.fillStyle = '#5d4037';
                    ctx.beginPath();
                    ctx.ellipse(px - 3, py - 2, pr * 0.75, pr * 0.5, 0.1, 0, Math.PI * 2);
                    ctx.fill();
                    
                    ctx.fillStyle = '#29b6f6';
                    ctx.beginPath();
                    ctx.arc(px + pr * 0.3, py - pr * 0.2, 4, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }

        // 3. Draw Clovers
        for (let r = 0; r < this.gridSize; r++) {
            for (let c = 0; c < this.gridSize; c++) {
                const cell = this.cells[r][c];
                if (cell.clover) {
                    const cx = c * cellSize + cellSize / 2;
                    const cy = r * cellSize + cellSize / 2;
                    const cr = cellSize * 0.18;
                    
                    ctx.fillStyle = '#4caf50';
                    ctx.strokeStyle = '#1b5e20';
                    ctx.lineWidth = 1.5;
                    
                    for (let angle = 0; angle < Math.PI * 2; angle += (Math.PI * 2) / 3) {
                        const lx = cx + Math.cos(angle) * cr * 0.6;
                        const ly = cy + Math.sin(angle) * cr * 0.6;
                        ctx.beginPath();
                        ctx.arc(lx, ly, cr * 0.5, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.stroke();
                    }
                    
                    ctx.beginPath();
                    ctx.moveTo(cx, cy);
                    ctx.quadraticCurveTo(cx + 4, cy + cr, cx + 2, cy + cr * 1.2);
                    ctx.stroke();
                }
            }
        }

        // 3a. Draw Flowers
        for (let r = 0; r < this.gridSize; r++) {
            for (let c = 0; c < this.gridSize; c++) {
                const cell = this.cells[r][c];
                if (cell.flower) {
                    const fx = c * cellSize + cellSize / 2;
                    const fy = r * cellSize + cellSize / 2;
                    const fr = cellSize * 0.22;
                    
                    if (cell.flower === 'dry') {
                        // Wilted, sad flower
                        ctx.fillStyle = '#8d6e63';
                        ctx.beginPath();
                        ctx.arc(fx, fy - 2, fr * 0.6, 0, Math.PI * 2);
                        ctx.fill();
                        
                        ctx.strokeStyle = '#5d4037';
                        ctx.lineWidth = 2;
                        ctx.beginPath();
                        ctx.moveTo(fx, fy + fr * 0.8);
                        ctx.quadraticCurveTo(fx - 4, fy + fr * 0.2, fx, fy - 2);
                        ctx.stroke();
                    } else {
                        // Beautiful blooming flower!
                        ctx.strokeStyle = '#2e7d32';
                        ctx.lineWidth = 2.5;
                        ctx.beginPath();
                        ctx.moveTo(fx, fy + fr * 0.9);
                        ctx.quadraticCurveTo(fx + 3, fy + fr * 0.3, fx, fy);
                        ctx.stroke();

                        // Leaves
                        ctx.fillStyle = '#4caf50';
                        ctx.beginPath();
                        ctx.ellipse(fx - 5, fy + 5, 4, 2, -Math.PI/6, 0, Math.PI * 2);
                        ctx.ellipse(fx + 5, fy + 5, 4, 2, Math.PI/6, 0, Math.PI * 2);
                        ctx.fill();

                        // Petals
                        ctx.fillStyle = '#ff4081';
                        for (let a = 0; a < Math.PI * 2; a += (Math.PI * 2) / 5) {
                            const px = fx + Math.cos(a) * fr * 0.6;
                            const py = fy + Math.sin(a) * fr * 0.6;
                            ctx.beginPath();
                            ctx.arc(px, py, fr * 0.45, 0, Math.PI * 2);
                            ctx.fill();
                        }

                        // Center
                        ctx.fillStyle = '#ffd54f';
                        ctx.beginPath();
                        ctx.arc(fx, fy, fr * 0.4, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
            }
        }

        // 3b. Draw Birds
        for (let r = 0; r < this.gridSize; r++) {
            for (let c = 0; c < this.gridSize; c++) {
                const cell = this.cells[r][c];
                if (cell.bird) {
                    const bx = c * cellSize + cellSize / 2;
                    const by = r * cellSize + cellSize / 2;
                    const br = cellSize * 0.22;

                    ctx.save();
                    ctx.translate(bx, by);
                    
                    // Tail
                    ctx.fillStyle = '#1e88e5';
                    ctx.beginPath();
                    ctx.moveTo(-br * 0.8, 0);
                    ctx.lineTo(-br * 1.2, -br * 0.4);
                    ctx.lineTo(-br * 1.0, br * 0.2);
                    ctx.closePath();
                    ctx.fill();

                    // Body
                    ctx.fillStyle = '#29b6f6';
                    ctx.beginPath();
                    ctx.arc(0, 0, br, 0, Math.PI * 2);
                    ctx.fill();

                    // Belly
                    ctx.fillStyle = '#e1f5fe';
                    ctx.beginPath();
                    ctx.ellipse(br * 0.2, br * 0.3, br * 0.6, br * 0.45, 0, 0, Math.PI * 2);
                    ctx.fill();

                    // Wing
                    ctx.fillStyle = '#0288d1';
                    ctx.beginPath();
                    ctx.ellipse(-br * 0.2, -br * 0.1, br * 0.4, br * 0.25, -Math.PI / 8, 0, Math.PI * 2);
                    ctx.fill();

                    // Beak
                    ctx.fillStyle = '#ffa726';
                    ctx.beginPath();
                    ctx.moveTo(br * 0.8, -br * 0.25);
                    ctx.lineTo(br * 1.3, 0);
                    ctx.lineTo(br * 0.8, br * 0.25);
                    ctx.closePath();
                    ctx.fill();

                    // Eye
                    ctx.fillStyle = '#212121';
                    ctx.beginPath();
                    ctx.arc(br * 0.35, -br * 0.3, 2, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.restore();
                }
            }
        }

        // 3c. Draw Seeds / Soil
        for (let r = 0; r < this.gridSize; r++) {
            for (let c = 0; c < this.gridSize; c++) {
                const cell = this.cells[r][c];
                if (cell.seed) {
                    const sx = c * cellSize + cellSize / 2;
                    const sy = r * cellSize + cellSize / 2;
                    const sr = cellSize * 0.25;

                    if (cell.seed === 'soil') {
                        // Soil mound
                        ctx.fillStyle = '#5d4037';
                        ctx.strokeStyle = '#3e2723';
                        ctx.lineWidth = 1.5;
                        ctx.beginPath();
                        ctx.moveTo(sx - sr, sy + sr * 0.6);
                        ctx.quadraticCurveTo(sx, sy - sr * 0.6, sx + sr, sy + sr * 0.6);
                        ctx.closePath();
                        ctx.fill();
                        ctx.stroke();

                        // Little pebbles
                        ctx.fillStyle = '#8d6e63';
                        ctx.beginPath();
                        ctx.arc(sx - 4, sy + 3, 2, 0, Math.PI * 2);
                        ctx.arc(sx + 5, sy + 1, 1.5, 0, Math.PI * 2);
                        ctx.fill();
                    } else {
                        // Grown plant / seedling
                        ctx.fillStyle = '#5d4037';
                        ctx.beginPath();
                        ctx.ellipse(sx, sy + sr * 0.5, sr * 0.8, sr * 0.3, 0, 0, Math.PI * 2);
                        ctx.fill();

                        ctx.strokeStyle = '#4caf50';
                        ctx.lineWidth = 3;
                        ctx.beginPath();
                        ctx.moveTo(sx, sy + sr * 0.4);
                        ctx.lineTo(sx, sy - sr * 0.5);
                        ctx.stroke();

                        ctx.fillStyle = '#81c784';
                        ctx.beginPath();
                        ctx.ellipse(sx - 6, sy - sr * 0.5, 7, 4, -Math.PI / 4, 0, Math.PI * 2);
                        ctx.ellipse(sx + 6, sy - sr * 0.5, 7, 4, Math.PI / 4, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
            }
        }

        // 4. Draw Hint Pathfinder Glow (Sniff Carrot)
        if (Date.now() < this.hintExpiry && this.hintPath) {
            ctx.save();
            ctx.strokeStyle = '#ffd54f';
            ctx.lineWidth = 6;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.shadowBlur = 12;
            ctx.shadowColor = 'rgba(255, 213, 79, 0.8)';
            ctx.beginPath();
            this.hintPath.forEach((pt, idx) => {
                const px = pt.x * cellSize + cellSize / 2;
                const py = pt.y * cellSize + cellSize / 2;
                if (idx === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            });
            ctx.stroke();
            ctx.restore();
        }

        // 5. DRAW CARROT DESTINATION
        const destX = this.destination.x * cellSize + cellSize / 2;
        const destY = this.destination.y * cellSize + cellSize / 2;
        const cr = cellSize * 0.25;

        ctx.fillStyle = '#4caf50';
        ctx.strokeStyle = '#1b5e20';
        ctx.lineWidth = 1.5;

        ctx.beginPath();
        ctx.ellipse(destX, destY - cr * 0.9, cr * 0.18, cr * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.ellipse(destX - cr * 0.35, destY - cr * 0.8, cr * 0.15, cr * 0.38, -Math.PI / 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.ellipse(destX + cr * 0.35, destY - cr * 0.8, cr * 0.15, cr * 0.38, Math.PI / 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ff9800';
        ctx.strokeStyle = '#5d4037';
        ctx.lineWidth = 2;

        ctx.beginPath();
        ctx.moveTo(destX - cr * 0.6, destY - cr * 0.4);
        ctx.quadraticCurveTo(destX, destY - cr * 0.7, destX + cr * 0.6, destY - cr * 0.4);
        ctx.lineTo(destX + cr * 0.15, destY + cr * 0.9);
        ctx.quadraticCurveTo(destX, destY + cr * 1.1, destX - cr * 0.15, destY + cr * 0.9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#e65100';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(destX - cr * 0.4, destY - cr * 0.1);
        ctx.lineTo(destX + cr * 0.2, destY - cr * 0.1);
        ctx.moveTo(destX - cr * 0.2, destY + cr * 0.35);
        ctx.lineTo(destX + cr * 0.3, destY + cr * 0.35);
        ctx.moveTo(destX - cr * 0.1, destY + cr * 0.65);
        ctx.lineTo(destX + cr * 0.2, destY + cr * 0.65);
        ctx.stroke();

        // 6. DRAW RABBIT PLAYER
        let plyX = this.player.x * cellSize + cellSize / 2;
        let plyY = this.player.y * cellSize + cellSize / 2;
        
        let visualY = 0;
        let scaleMul = 1.0;
        
        // Handle jump arc animation
        if (this.jumpAnimation) {
            const elapsed = this.jumpAnimation.progress;
            const startX = this.jumpAnimation.startX * cellSize + cellSize / 2;
            const startY = this.jumpAnimation.startY * cellSize + cellSize / 2;
            plyX = startX + (plyX - startX) * elapsed;
            plyY = startY + (plyY - startY) * elapsed;
            visualY = -Math.sin(elapsed * Math.PI) * cellSize * 0.8;
            scaleMul = 1.0 + Math.sin(elapsed * Math.PI) * 0.2;
        }

        let isTickling = Date.now() < this.tickleExpiry;
        let tickleAngle = 0;
        if (isTickling) {
            const time = Date.now();
            tickleAngle = Math.sin(time * 0.05) * 0.25;
            visualY = -Math.abs(Math.sin(time * 0.01)) * cellSize * 0.25;
            scaleMul = 1.0 + Math.sin(time * 0.03) * 0.1;
        }

        const pr = cellSize * 0.28;

        ctx.save();
        ctx.translate(plyX, plyY);
        if (this.facing === 'left') {
            ctx.scale(-1, 1);
        }
        if (isTickling) {
            ctx.rotate(tickleAngle);
        }

        if (this.cloverBoost > 0) {
            ctx.shadowBlur = 15;
            ctx.shadowColor = 'rgba(76, 175, 80, 0.8)';
        }

        let earOffsetAngle = 0;
        if (Date.now() < this.wiggleExpiry) {
            earOffsetAngle = Math.sin(Date.now() * 0.05) * 0.25;
        }

        // Ears
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#5d4037';
        ctx.lineWidth = 2;

        ctx.save();
        ctx.translate(-pr * 0.4, -pr * 0.9 + visualY);
        ctx.rotate(-0.05 + earOffsetAngle);
        ctx.beginPath();
        ctx.ellipse(0, 0, pr * 0.25 * scaleMul, pr * 0.75 * scaleMul, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        
        // Draw pink inner ear only if NOT facing up
        if (this.facing !== 'up') {
            ctx.fillStyle = '#ff80ab';
            ctx.beginPath();
            ctx.ellipse(0, 0, pr * 0.12 * scaleMul, pr * 0.5 * scaleMul, 0, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();

        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#5d4037';
        ctx.lineWidth = 2;

        ctx.save();
        ctx.translate(pr * 0.4, -pr * 0.9 + visualY);
        ctx.rotate(0.05 - earOffsetAngle);
        ctx.beginPath();
        ctx.ellipse(0, 0, pr * 0.25 * scaleMul, pr * 0.75 * scaleMul, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        
        // Draw pink inner ear only if NOT facing up
        if (this.facing !== 'up') {
            ctx.fillStyle = '#ff80ab';
            ctx.beginPath();
            ctx.ellipse(0, 0, pr * 0.12 * scaleMul, pr * 0.5 * scaleMul, 0, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();

        // Head Body
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#5d4037';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, visualY, pr * scaleMul, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Draw face features only if NOT facing up
        if (this.facing !== 'up') {
            let eyeX1, eyeX2, eyeY;
            let noseX, noseY;
            let blushX1, blushX2, blushY;

            if (this.facing === 'left' || this.facing === 'right') {
                // Side looking (facing right locally, left is handled by scale(-1,1))
                eyeX1 = -pr * 0.05;
                eyeX2 = pr * 0.5;
                eyeY = visualY - pr * 0.1;

                noseX = pr * 0.35;
                noseY = visualY + pr * 0.15;

                blushX1 = -pr * 0.25;
                blushX2 = pr * 0.75;
                blushY = visualY + pr * 0.2;
            } else {
                // Facing down (looking down)
                eyeX1 = -pr * 0.35;
                eyeX2 = pr * 0.35;
                eyeY = visualY + pr * 0.1;

                noseX = 0;
                noseY = visualY + pr * 0.3;

                blushX1 = -pr * 0.55;
                blushX2 = pr * 0.55;
                blushY = visualY + pr * 0.35;
            }

            // Eyes
            ctx.fillStyle = '#212121';
            ctx.beginPath();
            ctx.arc(eyeX1, eyeY, pr * 0.1, 0, Math.PI * 2);
            ctx.arc(eyeX2, eyeY, pr * 0.1, 0, Math.PI * 2);
            ctx.fill();

            // Blush cheeks
            ctx.fillStyle = 'rgba(255, 128, 171, 0.4)';
            ctx.beginPath();
            ctx.arc(blushX1, blushY, pr * 0.15, 0, Math.PI * 2);
            ctx.arc(blushX2, blushY, pr * 0.15, 0, Math.PI * 2);
            ctx.fill();

            // Nose
            ctx.fillStyle = '#ff4081';
            ctx.beginPath();
            ctx.moveTo(noseX, noseY);
            ctx.lineTo(noseX - pr * 0.15, noseY + pr * 0.15);
            ctx.lineTo(noseX + pr * 0.15, noseY + pr * 0.15);
            ctx.closePath();
            ctx.fill();
        }

        ctx.restore();
        ctx.shadowBlur = 0;

        // 7. Draw Digging Particle Animation
        if (this.digAnimation && Date.now() < this.digAnimation.expiry) {
            const anim = this.digAnimation;
            const ax = anim.x * cellSize + cellSize / 2;
            const ay = anim.y * cellSize + cellSize / 2;
            const remaining = anim.expiry - Date.now();
            
            ctx.fillStyle = '#5d4037';
            for (let i = 0; i < 12; i++) {
                const angle = (i * Math.PI / 6) + (remaining * 0.005);
                const dist = cellSize * 0.35 * (1.0 - remaining / 1000);
                const rx = ax + Math.cos(angle) * dist;
                const ry = ay + Math.sin(angle) * dist;
                const particleSize = 5 * (remaining / 1000);
                
                ctx.beginPath();
                ctx.arc(rx, ry, particleSize, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // 8. DRAW WOODEN FENCE WALLS
        ctx.strokeStyle = '#3e2723';
        ctx.lineWidth = cellSize * 0.15 + 4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        this.drawWallPass(cellSize);

        ctx.strokeStyle = '#8d6e63';
        ctx.lineWidth = cellSize * 0.15;
        this.drawWallPass(cellSize);

        ctx.strokeStyle = '#a1887f';
        ctx.lineWidth = cellSize * 0.04;
        this.drawWallPass(cellSize);

        // 9. DRAW RED WOODEN GATES WITH GOLD LATCHES
        this.gates.forEach(gate => {
            if (gate.open) return;
            
            let x1, y1, x2, y2;
            if (gate.type === 'right') {
                x1 = (gate.c1 + 1) * cellSize;
                y1 = gate.r1 * cellSize;
                x2 = x1;
                y2 = (gate.r1 + 1) * cellSize;
            } else {
                x1 = gate.c1 * cellSize;
                y1 = (gate.r1 + 1) * cellSize;
                x2 = (gate.c1 + 1) * cellSize;
                y2 = y1;
            }
            
            // Draw red gate
            ctx.strokeStyle = '#d32f2f';
            ctx.lineWidth = cellSize * 0.16;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
            
            // Draw gold latch
            const midX = (x1 + x2) / 2;
            const midY = (y1 + y2) / 2;
            ctx.fillStyle = '#ffd54f';
            ctx.strokeStyle = '#ffb300';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(midX, midY, cellSize * 0.08, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        });
    }

    /**
     * Helper to trace paths of all active grid cell barriers
     */
    drawWallPass(cellSize) {
        const rows = this.gridSize;
        const cols = this.gridSize;
        const ctx = this.ctx;

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const cell = this.cells[r][c];
                const x = c * cellSize;
                const y = r * cellSize;

                if (cell.walls.top && !cell.gateTop) {
                    ctx.beginPath();
                    ctx.moveTo(x, y);
                    ctx.lineTo(x + cellSize, y);
                    ctx.stroke();
                }
                if (cell.walls.left && !cell.gateLeft) {
                    ctx.beginPath();
                    ctx.moveTo(x, y);
                    ctx.lineTo(x, y + cellSize);
                    ctx.stroke();
                }
                if (cell.walls.right && c === cols - 1 && !cell.gateRight) {
                    ctx.beginPath();
                    ctx.moveTo(x + cellSize, y);
                    ctx.lineTo(x + cellSize, y + cellSize);
                    ctx.stroke();
                }
                if (cell.walls.bottom && r === rows - 1 && !cell.gateBottom) {
                    ctx.beginPath();
                    ctx.moveTo(x, y + cellSize);
                    ctx.lineTo(x + cellSize, y + cellSize);
                    ctx.stroke();
                }
            }
        }
    }


    /**
     * Web Audio synthesis engines (iOS Compatible)
     * Note: Oscillator and Gain node resources are created and closed rapidly to conserve memory.
     */
    playClickSound() {
        if (!this.soundEnabled || !this.audioCtx) return;
        try {
            const osc = this.audioCtx.createOscillator();
            const gain = this.audioCtx.createGain();
            
            osc.connect(gain);
            gain.connect(this.audioCtx.destination);
            
            osc.frequency.setValueAtTime(800, this.audioCtx.currentTime);
            gain.gain.setValueAtTime(0.08, this.audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.04);
            
            osc.start();
            osc.stop(this.audioCtx.currentTime + 0.05);
        } catch (e) {
            console.debug('Synth error ignored:', e);
        }
    }

    playMoveSound() {
        if (!this.soundEnabled || !this.audioCtx) return;
        try {
            const osc = this.audioCtx.createOscillator();
            const gain = this.audioCtx.createGain();
            
            osc.type = 'triangle';
            osc.connect(gain);
            gain.connect(this.audioCtx.destination);
            
            // Retro 8-bit upward pitch sweep
            const t = this.audioCtx.currentTime;
            osc.frequency.setValueAtTime(320, t);
            osc.frequency.exponentialRampToValueAtTime(640, t + 0.08);
            
            gain.gain.setValueAtTime(0.12, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
            
            osc.start();
            osc.stop(t + 0.09);
        } catch (e) {
            console.debug('Synth error ignored:', e);
        }
    }

    playWallBuzzSound() {
        if (!this.soundEnabled || !this.audioCtx) return;
        try {
            const osc = this.audioCtx.createOscillator();
            const gain = this.audioCtx.createGain();
            
            osc.type = 'sawtooth';
            osc.connect(gain);
            gain.connect(this.audioCtx.destination);
            
            const t = this.audioCtx.currentTime;
            osc.frequency.setValueAtTime(110, t);
            
            gain.gain.setValueAtTime(0.1, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
            
            osc.start();
            osc.stop(t + 0.13);
        } catch (e) {
            console.debug('Synth error ignored:', e);
        }
    }

    playVictoryArpeggio() {
        if (!this.soundEnabled || !this.audioCtx) return;
        try {
            const notes = [261.63, 329.63, 392.00, 523.25, 659.25, 783.99, 1046.50]; // C Major Sci-fi sweep notes
            const t = this.audioCtx.currentTime;
            
            notes.forEach((freq, idx) => {
                const noteTime = t + idx * 0.07;
                
                const osc = this.audioCtx.createOscillator();
                const gain = this.audioCtx.createGain();
                
                osc.type = 'sine';
                osc.connect(gain);
                gain.connect(this.audioCtx.destination);
                
                osc.frequency.setValueAtTime(freq, noteTime);
                gain.gain.setValueAtTime(0, noteTime);
                gain.gain.linearRampToValueAtTime(0.15, noteTime + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.25);
                
                osc.start(noteTime);
                osc.stop(noteTime + 0.3);
            });
        } catch (e) {
            console.debug('Synth error ignored:', e);
        }
    }

    /**
     * Run BFS Pathfinding search from rabbit position to carrot destination
     */
    runBFSPathfinder() {
        const start = { x: this.player.x, y: this.player.y };
        const goal = { x: this.destination.x, y: this.destination.y };
        
        const queue = [[start]];
        const visited = new Set();
        visited.add(`${start.x},${start.y}`);
        
        this.hintPath = null;
        
        while (queue.length > 0) {
            const path = queue.shift();
            const curr = path[path.length - 1];
            
            if (curr.x === goal.x && curr.y === goal.y) {
                this.hintPath = path;
                return;
            }
            
            const r = curr.y;
            const c = curr.x;
            const cell = this.cells[r][c];
            
            const neighbors = [];
            if (!cell.walls.top && r > 0) neighbors.push({ x: c, y: r - 1 });
            if (!cell.walls.bottom && r < this.gridSize - 1) neighbors.push({ x: c, y: r + 1 });
            if (!cell.walls.left && c > 0) neighbors.push({ x: c - 1, y: r });
            if (!cell.walls.right && c < this.gridSize - 1) neighbors.push({ x: c + 1, y: r });
            
            for (const n of neighbors) {
                const key = `${n.x},${n.y}`;
                if (!visited.has(key)) {
                    visited.add(key);
                    queue.push([...path, n]);
                }
            }
        }
    }

    /**
     * Synthetic retro sound effects for new interactive commands
     */
    playJumpSound() {
        if (!this.soundEnabled || !this.audioCtx) return;
        try {
            const osc = this.audioCtx.createOscillator();
            const gain = this.audioCtx.createGain();
            osc.type = 'triangle';
            osc.connect(gain);
            gain.connect(this.audioCtx.destination);
            const t = this.audioCtx.currentTime;
            osc.frequency.setValueAtTime(150, t);
            osc.frequency.exponentialRampToValueAtTime(600, t + 0.25);
            gain.gain.setValueAtTime(0.15, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
            osc.start();
            osc.stop(t + 0.26);
        } catch (e) {
            console.debug('Synth error ignored:', e);
        }
    }

    playGateOpenSound() {
        if (!this.soundEnabled || !this.audioCtx) return;
        try {
            const osc = this.audioCtx.createOscillator();
            const gain = this.audioCtx.createGain();
            osc.type = 'sawtooth';
            osc.connect(gain);
            gain.connect(this.audioCtx.destination);
            const t = this.audioCtx.currentTime;
            osc.frequency.setValueAtTime(120, t);
            osc.frequency.linearRampToValueAtTime(80, t + 0.4);
            gain.gain.setValueAtTime(0.1, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
            osc.start();
            osc.stop(t + 0.41);
        } catch (e) {
            console.debug('Synth error ignored:', e);
        }
    }

    playDigSound() {
        if (!this.soundEnabled || !this.audioCtx) return;
        try {
            const osc = this.audioCtx.createOscillator();
            const gain = this.audioCtx.createGain();
            osc.type = 'triangle';
            osc.connect(gain);
            gain.connect(this.audioCtx.destination);
            const t = this.audioCtx.currentTime;
            osc.frequency.setValueAtTime(80, t);
            osc.frequency.setValueAtTime(60, t + 0.1);
            osc.frequency.setValueAtTime(40, t + 0.2);
            gain.gain.setValueAtTime(0.2, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
            osc.start();
            osc.stop(t + 0.31);
        } catch (e) {
            console.debug('Synth error ignored:', e);
        }
    }

    playEatSound() {
        if (!this.soundEnabled || !this.audioCtx) return;
        try {
            const t = this.audioCtx.currentTime;
            [0, 0.08, 0.16].forEach((delay, idx) => {
                const osc = this.audioCtx.createOscillator();
                const gain = this.audioCtx.createGain();
                osc.type = 'sine';
                osc.connect(gain);
                gain.connect(this.audioCtx.destination);
                osc.frequency.setValueAtTime(idx % 2 === 0 ? 900 : 700, t + delay);
                gain.gain.setValueAtTime(0.12, t + delay);
                gain.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.06);
                osc.start(t + delay);
                osc.stop(t + delay + 0.07);
            });
        } catch (e) {
            console.debug('Synth error ignored:', e);
        }
    }

    playSniffSound() {
        if (!this.soundEnabled || !this.audioCtx) return;
        try {
            const t = this.audioCtx.currentTime;
            [0, 0.12].forEach((delay) => {
                const osc = this.audioCtx.createOscillator();
                const gain = this.audioCtx.createGain();
                osc.type = 'triangle';
                osc.connect(gain);
                gain.connect(this.audioCtx.destination);
                osc.frequency.setValueAtTime(1000, t + delay);
                osc.frequency.exponentialRampToValueAtTime(800, t + delay + 0.05);
                gain.gain.setValueAtTime(0.08, t + delay);
                gain.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.05);
                osc.start(t + delay);
                osc.stop(t + delay + 0.06);
            });
        } catch (e) {
            console.debug('Synth error ignored:', e);
        }
    }

    playWiggleSound() {
        if (!this.soundEnabled || !this.audioCtx) return;
        try {
            const t = this.audioCtx.currentTime;
            const osc = this.audioCtx.createOscillator();
            const gain = this.audioCtx.createGain();
            osc.type = 'sine';
            osc.connect(gain);
            gain.connect(this.audioCtx.destination);
            osc.frequency.setValueAtTime(1500, t);
            osc.frequency.linearRampToValueAtTime(1200, t + 0.3);
            gain.gain.setValueAtTime(0.06, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
            osc.start(t);
            osc.stop(t + 0.31);
        } catch (e) {
            console.debug('Synth error ignored:', e);
        }
    }

    playWaterSound() {
        if (!this.soundEnabled || !this.audioCtx) return;
        try {
            const t = this.audioCtx.currentTime;
            for (let i = 0; i < 8; i++) {
                const delay = i * 0.04;
                const osc = this.audioCtx.createOscillator();
                const gain = this.audioCtx.createGain();
                osc.type = 'sine';
                osc.connect(gain);
                gain.connect(this.audioCtx.destination);
                osc.frequency.setValueAtTime(600 + Math.random() * 400, t + delay);
                gain.gain.setValueAtTime(0.08, t + delay);
                gain.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.05);
                osc.start(t + delay);
                osc.stop(t + delay + 0.06);
            }
        } catch (e) {
            console.debug('Synth error ignored:', e);
        }
    }

    playScareSound() {
        if (!this.soundEnabled || !this.audioCtx) return;
        try {
            const t = this.audioCtx.currentTime;
            [0, 0.12].forEach((delay) => {
                const osc = this.audioCtx.createOscillator();
                const gain = this.audioCtx.createGain();
                osc.type = 'sine';
                osc.connect(gain);
                gain.connect(this.audioCtx.destination);
                osc.frequency.setValueAtTime(1000, t + delay);
                osc.frequency.exponentialRampToValueAtTime(1800, t + delay + 0.08);
                gain.gain.setValueAtTime(0.1, t + delay);
                gain.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.08);
                osc.start(t + delay);
                osc.stop(t + delay + 0.09);
            });
        } catch (e) {
            console.debug('Synth error ignored:', e);
        }
    }

    playPlantSound() {
        if (!this.soundEnabled || !this.audioCtx) return;
        try {
            const notes = [300, 450, 600, 900];
            const t = this.audioCtx.currentTime;
            notes.forEach((freq, idx) => {
                const delay = idx * 0.06;
                const osc = this.audioCtx.createOscillator();
                const gain = this.audioCtx.createGain();
                osc.type = 'sine';
                osc.connect(gain);
                gain.connect(this.audioCtx.destination);
                osc.frequency.setValueAtTime(freq, t + delay);
                gain.gain.setValueAtTime(0.1, t + delay);
                gain.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.15);
                osc.start(t + delay);
                osc.stop(t + delay + 0.16);
            });
        } catch (e) {
            console.debug('Synth error ignored:', e);
        }
    }

    playTickleSound() {
        if (!this.soundEnabled || !this.audioCtx) return;
        try {
            const t = this.audioCtx.currentTime;
            for (let i = 0; i < 6; i++) {
                const delay = i * 0.08;
                const osc = this.audioCtx.createOscillator();
                const gain = this.audioCtx.createGain();
                osc.type = 'triangle';
                osc.connect(gain);
                gain.connect(this.audioCtx.destination);
                osc.frequency.setValueAtTime(800 + (i % 2 === 0 ? 200 : 0), t + delay);
                gain.gain.setValueAtTime(0.08, t + delay);
                gain.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.07);
                osc.start(t + delay);
                osc.stop(t + delay + 0.08);
            }
        } catch (e) {
            console.debug('Synth error ignored:', e);
        }
    }
}


// Global bootstrapper
window.addEventListener('DOMContentLoaded', () => {
    window.GameEngine = new NeuralGameEngine();
    window.GameEngine.init();
});
