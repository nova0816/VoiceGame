/**
 * Neural Maze - Speech Recognition and Audio Visualizer Controller
 * Compatible with desktop browsers and Safari on iPadOS.
 */

class NeuralSpeechController {
    constructor() {
        this.recognition = null;
        this.recognizing = false;
        this.audioCtx = null;
        this.analyser = null;
        this.micStream = null;
        this.visualizerCanvas = null;
        this.visualizerCtx = null;
        this.animationFrameId = null;
        
        // Command mappings including common homophones and phonetic mishearings
        this.commandMap = {
            'up': ['go up', 'go-up', 'goup', 'growup', 'grow-up', 'up', 'app', 'off', 'out', 'top', 'hub', 'coop'],
            'down': ['go down', 'go-down', 'godown', 'down', 'town', 'done', 'don', 'brown', 'bound', 'going', 'downward'],
            'left': ['go left', 'go-left', 'goleft', 'left', 'let', 'lift', 'laugh', 'last', 'lef', 'lif'],
            'right': ['go right', 'go-right', 'goright', 'right', 'write', 'rite', 'light', 'ride', 'white', 'route', 'alright', 'allright', 'wite', 'yite', 'rit', 'wit', 'yit'],
            'jump': [
                'jump over the puddle', 'jump over puddle', 'jump puddle', 'jumpover', 'jump-over',
                'jump over', 'jumbo ver', 'jump ower', 'jump other', 'jump cover', 'dump over', 'john over',
                'leap over', 'hop over', 'leap puddle', 'hop puddle',
                'jump', 'leap', 'hop', 'vault', 'spring',
                'jump over to the top', 'jump over up', 'jump over to the up', 'jump up', 'leap up', 'hop up', 'jump top', 'jump over the top',
                'leap over to the top', 'leap over up', 'leap over to the up', 'leap top', 'leap over the top',
                'hop over to the top', 'hop over up', 'hop top',
                'jump over to the bottom', 'jump over down', 'jump over to the down', 'jump down', 'leap down', 'hop down', 'jump bottom', 'jump over the bottom',
                'leap over to the bottom', 'leap over down', 'leap over to the down', 'leap bottom', 'leap over the bottom',
                'hop over to the bottom', 'hop over down', 'hop bottom',
                'jump over to the left', 'jump over left', 'jump left', 'leap left', 'hop left', 'jump over the left',
                'leap over to the left', 'leap over left', 'leap left', 'leap over the left',
                'hop over to the left', 'hop over left', 'hop left',
                'jump over to the right', 'jump over right', 'jump right', 'leap right', 'hop right', 'jump over the right',
                'leap over to the right', 'leap over right', 'leap right', 'leap over the right',
                'hop over to the right', 'hop over right', 'hop right'
            ],
            'open': ['open the door', 'open door', 'unlock door', 'unlock the door', 'open the gate', 'open gate', 'open', 'unlock'],
            'dig': ['tunnel under', 'dig a hole', 'dig hole', 'dig tunnel', 'dig dig', 'dig', 'tunnel'],
            'eat': ['munch clover', 'chew clover', 'eat clover', 'eat leaf', 'eat grass', 'eat', 'munch', 'chew'],
            'sniff': ['sniff carrot', 'find carrot', 'smell carrot', 'where carrot', 'find path', 'sniff', 'smell'],
            'wiggle': ['wiggle ears', 'shake ears', 'ear wiggle', 'wiggle', 'shake'],
            'water': ['water flower', 'water the flower', 'water plant', 'water', 'pour water', 'water-flower'],
            'scare': ['scare bird', 'scare the bird', 'shoo bird', 'scare', 'shoo', 'go away bird', 'fly away', 'scare-bird', 'shoo-bird'],
            'plant': ['plant seed', 'plant the seed', 'plant carrot', 'plant', 'sow seed', 'plant-seed'],
            'tickle': ['tickle bunny', 'tickle rabbit', 'tickle', 'giggle', 'tickle-bunny']
        };


        // Tracks already processed commands per speech result block
        // Map structure: resultBlockIndex -> countOfProcessedCommandWords
        this.processedBlocks = new Map();
        
        // Event callbacks
        this.onCommandCallback = null;
        this.onStatusChangeCallback = null;
        this.onErrorCallback = null;
        
        this.isSpeechInitialized = false;
        this.paused = false;
    }

    /**
     * Set external AudioContext created on user gesture (required for iPad/Safari)
     */
    setAudioContext(ctx) {
        this.audioCtx = ctx;
    }

    /**
     * Initialize Speech Recognition and Audio Visualizer
     */
    init(onCommand, onStatusChange, onError) {
        this.onCommandCallback = onCommand;
        this.onStatusChangeCallback = onStatusChange;
        this.onErrorCallback = onError;

        // Initialize Web Speech API
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            if (this.onErrorCallback) {
                this.onErrorCallback('Speech recognition is not supported in this browser. Please use Chrome, Safari, or Edge.');
            }
            return false;
        }

        try {
            this.recognition = new SpeechRecognition();
            this.recognition.continuous = true;
            this.recognition.interimResults = true;
            this.recognition.lang = 'en-US';
            this.recognition.maxAlternatives = 1;

            this.setupRecognitionListeners();
            this.isSpeechInitialized = true;
            return true;
        } catch (e) {
            console.error('Error initializing SpeechRecognition:', e);
            if (this.onErrorCallback) {
                this.onErrorCallback('Failed to initialize speech recognition: ' + e.message);
            }
            return false;
        }
    }

    /**
     * Set up event listeners on SpeechRecognition object
     */
    setupRecognitionListeners() {
        this.recognition.onstart = () => {
            this.recognizing = true;
            this.updateStatus('LISTENING', 'green');
            this.processedBlocks.clear();
        };

        this.recognition.onerror = (event) => {
            console.warn('Speech recognition error event:', event.error);
            
            if (event.error === 'no-speech') {
                // Ignore silent timeouts, the onend listener will handle restarting
                this.updateStatus('SILENT_RECOVERY', 'yellow');
                return;
            }

            this.recognizing = false;
            let errMsg = 'Speech recognition error: ' + event.error;

            if (event.error === 'not-allowed') {
                errMsg = 'Microphone access denied. Please enable mic permissions in your browser settings.';
            } else if (event.error === 'service-not-allowed') {
                errMsg = 'Speech service not allowed. Note: Chrome/Safari require HTTPS (or localhost) to use speech recognition.';
            } else if (event.error === 'audio-capture') {
                errMsg = 'No microphone detected. Please plug in a microphone and refresh.';
            } else if (event.error === 'network') {
                errMsg = 'Network error. Online voice engines require a stable internet connection.';
            }

            // Stop recognition completely to prevent browser freezing from infinite loops
            this.stop();

            if (this.onErrorCallback) {
                this.onErrorCallback(errMsg);
            }
        };

        this.recognition.onend = () => {
            this.recognizing = false;
            // Watchdog restart if we are supposed to be active
            if (this.isSpeechInitialized && this.active) {
                this.updateStatus('RECONNECTING', 'yellow');
                setTimeout(() => {
                    if (this.active && !this.recognizing) {
                        this.startRecognition();
                    }
                }, 300); // Small delay to prevent tight CPU looping
            } else if (this.paused) {
                this.updateStatus('MIC_PAUSED', 'yellow');
            } else {
                this.updateStatus('OFFLINE', 'red');
            }
        };

        this.recognition.onresult = (event) => {
            this.updateStatus('SPEECH_DETECTED', 'green');
            
            // Loop through new results
            for (let i = event.resultIndex; i < event.results.length; i++) {
                const result = event.results[i];
                const transcript = result[0].transcript.trim().toLowerCase();
                
                // Track commands triggered in this result block
                if (!this.processedBlocks.has(i)) {
                    this.processedBlocks.set(i, 0);
                }
                
                const processedCount = this.processedBlocks.get(i);
                
                // Parse transcript into list of matching commands using a phrase-based greedy scanner
                const matchedCommands = this.parseTranscript(transcript);
                
                // If we have new commands in this block that we haven't executed yet
                if (matchedCommands.length > processedCount) {
                    // Get only the newly spoken command tokens
                    const newCommands = matchedCommands.slice(processedCount);
                    
                    newCommands.forEach(cmd => {
                        if (this.onCommandCallback) {
                            this.onCommandCallback(cmd);
                        }
                    });
                    
                    // Update count of processed commands for this block
                    this.processedBlocks.set(i, matchedCommands.length);
                }

                // If block is finalized, clear it from Map later to save memory
                if (result.isFinal) {
                    // Keep for a short window, then delete to prevent size growth
                    setTimeout(() => {
                        this.processedBlocks.delete(i);
                    }, 5000);
                }
            }
        };
    }

    /**
     * Parse continuous speech transcript text into a list of actions.
     * Uses greedy left-to-right scanning to match the longest phrase from commandMap.
     */
    parseTranscript(text) {
        const clean = text.toLowerCase()
            .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?]/g, " ")
            .replace(/\s+/g, " ")
            .trim();
        
        if (!clean) return [];

        const commands = [];
        const words = clean.split(" ");
        let i = 0;
        
        while (i < words.length) {
            let matched = false;
            // Match up to 4 words starting from current word index i
            for (let len = 4; len >= 1; len--) {
                if (i + len <= words.length) {
                    const phrase = words.slice(i, i + len).join(" ");
                    const cmd = this.matchPhraseToCommand(phrase);
                    if (cmd) {
                        commands.push(cmd);
                        i += len;
                        matched = true;
                        break;
                    }
                }
            }
            if (!matched) {
                i++;
            }
        }
        return commands;
    }

    /**
     * Map a raw spoken phrase/word to clean command name
     */
    matchPhraseToCommand(phrase) {
        // 1. Check direct map first
        for (const [cmd, phrases] of Object.entries(this.commandMap)) {
            if (phrases.includes(phrase)) {
                return cmd;
            }
        }
        
        // 2. Perform fuzzy word matching for single-word tokens
        if (!phrase.includes(" ")) {
            return this.matchWordFuzzy(phrase);
        }
        
        return null;
    }

    /**
     * Phonetic and child-voice fuzzy matches for single words
     */
    matchWordFuzzy(word) {
        // Up triggers (handles "uh", "ap", "cup", or words ending/containing "up")
        if (word === 'uh' || word === 'ap' || word.includes('up')) {
            return 'up';
        }
        
        // Down triggers (handles "dow", "daw", "gown", "bown", "downward")
        if (word.startsWith('dow') || word.startsWith('daw') || word.includes('down') || word.endsWith('own')) {
            return 'down';
        }
        
        // Left triggers (handles "lef", "lif", "lefty", "wleft")
        if (word.startsWith('lef') || word.startsWith('lif') || word.includes('left')) {
            return 'left';
        }
        
        // Right triggers (handles "wite" / "yite" / "lite" / "righty" r-substitution)
        if (word.startsWith('wit') || word.startsWith('yit') || word.startsWith('rit') || word.includes('right') || word.includes('rite')) {
            return 'right';
        }

        // Jump triggers
        if (word.startsWith('jum') || word.endsWith('ump') || word === 'jup' || word === 'lep' || word === 'hop' || word === 'leap' || word === 'leep') {
            return 'jump';
        }

        // Open triggers
        if (word.startsWith('ope') || word === 'opn' || word === 'op') {
            return 'open';
        }

        // Dig triggers
        if (word.startsWith('di') || word === 'deg' || word === 'tun') {
            return 'dig';
        }

        // Eat triggers
        if (word.startsWith('ea') || word === 'et' || word.startsWith('munc') || word.startsWith('che')) {
            return 'eat';
        }

        // Sniff triggers
        if (word.startsWith('sni') || word.startsWith('snee') || word.startsWith('smel')) {
            return 'sniff';
        }

        // Wiggle triggers
        if (word.startsWith('wig') || word.startsWith('shak')) {
            return 'wiggle';
        }

        // Water triggers
        if (word.startsWith('wat') || word === 'pour') {
            return 'water';
        }

        // Scare triggers
        if (word.startsWith('sca') || word.startsWith('sho') || word === 'bird') {
            return 'scare';
        }

        // Plant triggers
        if (word.startsWith('pla') || word.startsWith('sow') || word === 'seed') {
            return 'plant';
        }

        // Tickle triggers
        if (word.startsWith('tic') || word === 'giggle') {
            return 'tickle';
        }

        return null;
    }

    /**
     * Safely start speech recognition service
     */
    startRecognition() {
        if (!this.recognition) return;
        try {
            this.recognition.start();
        } catch (e) {
            // SpeechRecognition is stateful; if it's already running, start() will throw.
            // We can ignore this safely.
            console.debug('Start failed (probably already running):', e);
        }
    }

    /**
     * Enable system listening state
     */
    start() {
        this.paused = false;
        this.active = true;
        this.startRecognition();
        this.startVisualizer();
    }

    /**
     * Disable system listening state
     */
    stop() {
        this.paused = false;
        this.active = false;
        if (this.recognition) {
            try {
                this.recognition.stop();
            } catch (e) {
                console.error('Error stopping recognition:', e);
            }
        }
        this.stopVisualizer();
        this.updateStatus('OFFLINE', 'red');
    }

    pause() {
        this.paused = true;
        this.active = false;
        if (this.recognition) {
            try {
                this.recognition.stop();
            } catch (e) {
                console.error('Error stopping recognition:', e);
            }
        }
        this.stopVisualizer();
        this.drawStaticVisualizer();
        this.updateStatus('MIC_PAUSED', 'yellow');
    }

    /**
     * Update UI status indicators
     */
    updateStatus(text, colorClass) {
        if (this.onStatusChangeCallback) {
            this.onStatusChangeCallback(text, colorClass);
        }
    }

    /**
     * Request microphone access and start neon canvas visualizer
     */
    async startVisualizer() {
        this.visualizerCanvas = document.getElementById('visualizer-canvas');
        if (!this.visualizerCanvas) return;
        
        this.visualizerCtx = this.visualizerCanvas.getContext('2d');
        
        // Match canvas dimensions to layout container bounding rect
        const rect = this.visualizerCanvas.parentNode.getBoundingClientRect();
        this.visualizerCanvas.width = rect.width;
        this.visualizerCanvas.height = rect.height;

        try {
            // Retrieve microphone stream
            this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
            
            // Set up analyzer node
            if (!this.audioCtx) {
                // Fallback context if not supplied by user interaction
                const AudioContextClass = window.AudioContext || window.webkitAudioContext;
                this.audioCtx = new AudioContextClass();
            }

            // Ensure AudioContext is active (iOS Safari holds it suspended)
            if (this.audioCtx.state === 'suspended') {
                await this.audioCtx.resume();
            }

            const source = this.audioCtx.createMediaStreamSource(this.micStream);
            this.analyser = this.audioCtx.createAnalyser();
            this.analyser.fftSize = 128; // Responsive, small fft for smooth waves
            source.connect(this.analyser);

            document.getElementById('mic-icon').classList.add('active');
            this.drawVisualizer();
        } catch (e) {
            console.warn('Microphone visualizer initiation failed:', e);
            // Draw a subtle placeholder static sine wave if mic access fails
            this.drawStaticVisualizer();
        }
    }

    /**
     * Shut down visualizer capture streams
     */
    stopVisualizer() {
        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }

        if (this.micStream) {
            this.micStream.getTracks().forEach(track => track.stop());
            this.micStream = null;
        }

        const micIcon = document.getElementById('mic-icon');
        if (micIcon) {
            micIcon.classList.remove('active');
        }

        // Clear canvas
        if (this.visualizerCtx && this.visualizerCanvas) {
            this.visualizerCtx.clearRect(0, 0, this.visualizerCanvas.width, this.visualizerCanvas.height);
        }
    }

    /**
     * Draw real-time oscillating sine waves reflecting voice volume
     */
    drawVisualizer() {
        if (!this.analyser || !this.visualizerCtx || !this.visualizerCanvas) return;

        const bufferLength = this.analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        
        const draw = () => {
            if (!this.active) return;
            this.animationFrameId = requestAnimationFrame(draw);

            this.analyser.getByteTimeDomainData(dataArray);

            // Dynamically adjust canvas size to match container reflows
            const rect = this.visualizerCanvas.parentNode.getBoundingClientRect();
            if (this.visualizerCanvas.width !== rect.width || this.visualizerCanvas.height !== rect.height) {
                this.visualizerCanvas.width = rect.width;
                this.visualizerCanvas.height = rect.height;
            }

            const width = this.visualizerCanvas.width;
            const height = this.visualizerCanvas.height;

            this.visualizerCtx.fillStyle = 'rgba(0, 0, 0, 0.2)'; // Fades trailing wave frames
            this.visualizerCtx.fillRect(0, 0, width, height);

            // Draw center grid line
            this.visualizerCtx.strokeStyle = 'rgba(0, 240, 255, 0.05)';
            this.visualizerCtx.lineWidth = 1;
            this.visualizerCtx.beginPath();
            this.visualizerCtx.moveTo(0, height / 2);
            this.visualizerCtx.lineTo(width, height / 2);
            this.visualizerCtx.stroke();

            // Draw active neon wave
            this.visualizerCtx.lineWidth = 2.5;
            this.visualizerCtx.strokeStyle = '#00f0ff';
            this.visualizerCtx.shadowBlur = 8;
            this.visualizerCtx.shadowColor = 'rgba(0, 240, 255, 0.6)';
            
            this.visualizerCtx.beginPath();

            const sliceWidth = width / bufferLength;
            let x = 0;

            for (let i = 0; i < bufferLength; i++) {
                // Normalize byte data [-1.0, 1.0]
                const v = dataArray[i] / 128.0;
                
                // Amplify voice spikes slightly for richer visuals
                const deviation = (v - 1.0) * 1.5;
                const y = (height / 2) + deviation * (height / 2);

                if (i === 0) {
                    this.visualizerCtx.moveTo(x, y);
                } else {
                    this.visualizerCtx.lineTo(x, y);
                }

                x += sliceWidth;
            }

            this.visualizerCtx.lineTo(width, height / 2);
            this.visualizerCtx.stroke();
            this.visualizerCtx.shadowBlur = 0; // Reset shadow blur
        };

        draw();
    }

    /**
     * Static neon waves placeholder drawn when mic permissions are offline/blocked
     */
    drawStaticVisualizer() {
        if (!this.visualizerCtx || !this.visualizerCanvas) return;
        
        let offset = 0;
        const draw = () => {
            if (this.micStream) return;
            if (!this.paused && !this.active) return;
            
            this.animationFrameId = requestAnimationFrame(draw);
            
            // Dynamically adjust canvas size to match container reflows
            const rect = this.visualizerCanvas.parentNode.getBoundingClientRect();
            if (this.visualizerCanvas.width !== rect.width || this.visualizerCanvas.height !== rect.height) {
                this.visualizerCanvas.width = rect.width;
                this.visualizerCanvas.height = rect.height;
            }

            const width = this.visualizerCanvas.width;
            const height = this.visualizerCanvas.height;
            
            this.visualizerCtx.fillStyle = 'rgba(0, 0, 0, 0.2)';
            this.visualizerCtx.fillRect(0, 0, width, height);
            
            this.visualizerCtx.lineWidth = 1.5;
            this.visualizerCtx.strokeStyle = this.paused ? 'rgba(255, 213, 79, 0.4)' : 'rgba(255, 0, 85, 0.25)';
            
            this.visualizerCtx.beginPath();
            for (let x = 0; x < width; x++) {
                const y = (height / 2) + Math.sin(x * 0.05 + offset) * 3;
                if (x === 0) {
                    this.visualizerCtx.moveTo(x, y);
                } else {
                    this.visualizerCtx.lineTo(x, y);
                }
            }
            this.visualizerCtx.stroke();
            offset += 0.05;
        };
        draw();
    }
}

// Global hook
window.SpeechController = new NeuralSpeechController();
