const video = document.getElementById('webcam');
const canvas = document.getElementById('overlay-canvas');
const startBtn = document.getElementById('start-btn');
const loader = document.getElementById('loader');
const emotionLabel = document.getElementById('emotion-label');
const confidenceFill = document.getElementById('confidence-fill');
const trackName = document.getElementById('track-name');
const genreInfo = document.getElementById('genre-info');
const audioPlayer = document.getElementById('audio-player');
const visualizer = document.getElementById('visualizer');

// Map emotions to songs and UI metadata
const emotionMusicMap = {
  neutral: {
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
    name: 'Chill Vibes',
    genre: 'Lo-Fi / Ambient',
    colorVar: '--bg-color-neutral'
  },
  happy: {
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
    name: 'Upbeat Joy',
    genre: 'Pop / Dance',
    colorVar: '--bg-color-happy'
  },
  sad: {
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3',
    name: 'Melancholy Strings',
    genre: 'Acoustic / Slow',
    colorVar: '--bg-color-sad'
  },
  angry: {
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3',
    name: 'Intense Rhythm',
    genre: 'Rock / Heavy',
    colorVar: '--bg-color-angry'
  },
  surprised: {
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3',
    name: 'Electric Shock',
    genre: 'EDM / Fast',
    colorVar: '--bg-color-surprised'
  },
  fearful: {
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-6.mp3',
    name: 'Tense Atmosphere',
    genre: 'Cinematic / Suspense',
    colorVar: '--bg-color-fearful'
  },
  disgusted: {
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-7.mp3',
    name: 'Experimental Grime',
    genre: 'Alternative / Grunge',
    colorVar: '--bg-color-disgusted'
  }
};

let currentEmotion = null;
let debounceTimer = null;
let isModelsLoaded = false;
let isAudioPlaying = false;

// We use vladmandic's face-api models via jsdelivr for reliability
const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/';

// Load AI Models
async function loadModels() {
  try {
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
      faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL)
    ]);
    isModelsLoaded = true;
    loader.classList.add('hidden');
    startBtn.disabled = false;
    startBtn.textContent = 'Start Camera';
  } catch (error) {
    console.error("Error loading models:", error);
    loader.innerHTML = '<p>Error loading models. Please check your connection.</p>';
  }
}

// Start Video
startBtn.addEventListener('click', async () => {
  if (!isModelsLoaded) return;
  
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: {} });
    video.srcObject = stream;
    startBtn.style.display = 'none'; // hide button once started
  } catch (err) {
    console.error("Error accessing webcam:", err);
    alert("Please allow camera access to use this app.");
  }
});

// Setup audio events to sync visualizer
audioPlayer.addEventListener('play', () => {
  isAudioPlaying = true;
  visualizer.classList.add('active');
});

audioPlayer.addEventListener('pause', () => {
  isAudioPlaying = false;
  visualizer.classList.remove('active');
});

audioPlayer.addEventListener('ended', () => {
  isAudioPlaying = false;
  visualizer.classList.remove('active');
});

// Play mapped song
function playSongForEmotion(emotion) {
  if (currentEmotion === emotion) return; // Already playing this emotion's song
  
  currentEmotion = emotion;
  const track = emotionMusicMap[emotion] || emotionMusicMap['neutral'];
  
  // Update UI
  emotionLabel.textContent = emotion;
  emotionLabel.className = `emotion-label emotion-${emotion}`;
  document.body.style.backgroundColor = `var(${track.colorVar})`;
  
  trackName.textContent = track.name;
  genreInfo.textContent = `Genre: ${track.genre}`;
  
  // Change audio
  const wasPlaying = !audioPlayer.paused;
  audioPlayer.src = track.url;
  
  // Always try to play if we just switched songs based on emotion
  audioPlayer.play().catch(err => {
    console.log("Autoplay prevented or interaction required first.", err);
  });
}

let pendingEmotion = null;

// Video Play Event - Start detecting
video.addEventListener('play', () => {
  const displaySize = { width: video.videoWidth || video.clientWidth, height: video.videoHeight || video.clientHeight };
  faceapi.matchDimensions(canvas, displaySize);
  
  setInterval(async () => {
    // Detect faces and expressions
    const detections = await faceapi.detectAllFaces(video, new faceapi.TinyFaceDetectorOptions())
                                    .withFaceExpressions();
    
    // Clear canvas
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    if (detections.length > 0) {
      // Resize detections to fit canvas
      const resizedDetections = faceapi.resizeResults(detections, displaySize);
      faceapi.draw.drawDetections(canvas, resizedDetections);
      faceapi.draw.drawFaceExpressions(canvas, resizedDetections); // Show expression on video
      
      // Get highest confidence expression
      const expressions = detections[0].expressions;
      let highestEmotion = 'neutral';
      let maxConfidence = 0;
      
      for (const [emotion, confidence] of Object.entries(expressions)) {
        if (confidence > maxConfidence) {
          maxConfidence = confidence;
          highestEmotion = emotion;
        }
      }
      
      // Update confidence bar UI immediately
      confidenceFill.style.width = `${Math.round(maxConfidence * 100)}%`;
      
      if (maxConfidence > 0.4) {
        if (highestEmotion !== currentEmotion) {
          if (highestEmotion !== pendingEmotion) {
            // New emotion detected, start the timer to switch
            pendingEmotion = highestEmotion;
            if (debounceTimer) clearTimeout(debounceTimer);
            
            debounceTimer = setTimeout(() => {
              playSongForEmotion(highestEmotion);
              pendingEmotion = null;
            }, 800); // Require 800ms consistency
          }
        } else {
          // If we detected the current playing emotion again, cancel any pending changes
          if (debounceTimer) {
            clearTimeout(debounceTimer);
            debounceTimer = null;
            pendingEmotion = null;
          }
        }
      }

      
    } else {
      // No face detected
      confidenceFill.style.width = '0%';
    }
  }, 200); // Run detection every 200ms
});

// Initialize
startBtn.disabled = true;
startBtn.textContent = 'Loading Models...';
loadModels();
