class VoiceRecorder {
    constructor() {
        this.mediaRecorder = null;
        this.chunks = [];
        this.startTime = null;
        this.timerInterval = null;
        this.stream = null;
    }

    async start() {
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        this.chunks = [];
        this.mediaRecorder = new MediaRecorder(this.stream);
        this.mediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) this.chunks.push(e.data);
        };
        this.mediaRecorder.start();
        this.startTime = Date.now();
        return new Promise((resolve) => {
            this.mediaRecorder.onstart = resolve;
        });
    }

    stop() {
        return new Promise((resolve) => {
            this.mediaRecorder.onstop = () => {
                const blob = new Blob(this.chunks, { type: 'audio/webm' });
                this.cleanup();
                resolve(blob);
            };
            this.mediaRecorder.stop();
        });
    }

    cancel() {
        if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
            this.mediaRecorder.stop();
        }
        this.cleanup();
    }

    cleanup() {
        if (this.stream) {
            this.stream.getTracks().forEach(t => t.stop());
            this.stream = null;
        }
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }
    }

    getElapsed() {
        if (!this.startTime) return '0:00';
        const sec = Math.floor((Date.now() - this.startTime) / 1000);
        const m = Math.floor(sec / 60);
        const s = sec % 60;
        return `${m}:${s.toString().padStart(2, '0')}`;
    }

    startTimer(el) {
        this.timerInterval = setInterval(() => {
            el.textContent = this.getElapsed();
        }, 500);
    }
}
