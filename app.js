// Elements
const videoElement = document.getElementById('input_video');
const canvasElement = document.getElementById('output_canvas');
const canvasCtx = canvasElement.getContext('2d');
const statusText = document.getElementById('status');
const container = document.getElementById('canvas-container');
const toggleBtn = document.getElementById('toggleEngine');
const imageUpload = document.getElementById('imageUpload');
const toggleView = document.getElementById('toggleView');

// State Variables
let isPinching = false;
let pinchDistance = 0;
let currentShape = 'sphere';
let particleColor = new THREE.Color(0x00f2fe);
let isEngineRunning = true;
let isShowingImage = false;

// Rotation tracking
let handCenter = { x: 0, y: 0 };
let targetRotationX = 0;
let targetRotationY = 0;

// Start/Stop Logic
toggleBtn.addEventListener('click', () => {
    isEngineRunning = !isEngineRunning;
    if (isEngineRunning) {
        toggleBtn.innerHTML = '<span>🛑</span> Stop Engine';
        toggleBtn.style.background = 'linear-gradient(90deg, #ff0844 0%, #ffb199 100%)';
        toggleBtn.style.boxShadow = '0 4px 15px rgba(255, 8, 68, 0.4)';
    } else {
        toggleBtn.innerHTML = '<span>🚀</span> Start Engine';
        toggleBtn.style.background = 'linear-gradient(90deg, #00c6ff 0%, #0072ff 100%)';
        toggleBtn.style.boxShadow = '0 4px 15px rgba(0, 198, 255, 0.4)';
    }
});

// View Toggle Logic
toggleView.addEventListener('click', () => {
    isShowingImage = !isShowingImage;
    if (isShowingImage) {
        toggleView.innerHTML = '<span>✨</span> Show Hologram Particles';
        particlesMesh.visible = false;
        if (imageMesh) imageMesh.visible = true;
    } else {
        toggleView.innerHTML = '<span>👁️</span> Show Original Image';
        particlesMesh.visible = true;
        if (imageMesh) imageMesh.visible = false;
    }
});
// Image Upload Logic
imageUpload.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
            // Create a temporary canvas to read the image pixels
            const tempCanvas = document.createElement('canvas');
            const tempCtx = tempCanvas.getContext('2d');

            // Resize image to max 100x100 to map to particles
            const size = 100;
            tempCanvas.width = size;
            tempCanvas.height = size;

            // Draw image scaled
            tempCtx.drawImage(img, 0, 0, size, size);

            // Get pixel data
            const imgData = tempCtx.getImageData(0, 0, size, size).data;

            let targetPositions = new Float32Array(particleCount * 3);

            // Extract non-transparent pixels
            const validPixels = [];
            for (let y = 0; y < size; y++) {
                for (let x = 0; x < size; x++) {
                    const idx = (y * size + x) * 4;
                    const alpha = imgData[idx + 3];
                    if (alpha > 128) {
                        validPixels.push({
                            x: (x - size / 2) * 2,     // Center and scale up slightly
                            y: -(y - size / 2) * 2,    // Invert Y for 3D coordinate system
                            r: imgData[idx] / 255,
                            g: imgData[idx + 1] / 255,
                            b: imgData[idx + 2] / 255
                        });
                    }
                }
            }

            // Distribute the 2000 particles across the valid pixels
            const colorArr = geometry.attributes.color.array;

            if (validPixels.length > 0) {
                for (let i = 0; i < particleCount; i++) {
                    // Pick a random valid pixel from the image to represent
                    const randomPixel = validPixels[Math.floor(Math.random() * validPixels.length)];
                    targetPositions[i * 3] = randomPixel.x + (Math.random() - 0.5) * 1.5; // Slight jitter
                    targetPositions[i * 3 + 1] = randomPixel.y + (Math.random() - 0.5) * 1.5;
                    targetPositions[i * 3 + 2] = (Math.random() - 0.5) * 10; // Slight depth

                    // Assign the pixel's color to this particle
                    colorArr[i * 3] = randomPixel.r;
                    colorArr[i * 3 + 1] = randomPixel.g;
                    colorArr[i * 3 + 2] = randomPixel.b;
                }

                // ----------------------------------------
                // Setup Original Image Mesh
                // ----------------------------------------
                const aspect = img.width / img.height;
                const planeWidth = 100 * aspect;
                const planeHeight = 100;

                if (imageMesh) {
                    scene.remove(imageMesh);
                    imageMesh.geometry.dispose();
                    imageMesh.material.dispose();
                }

                const imgTexture = new THREE.Texture(img);
                imgTexture.needsUpdate = true;

                const planeGeometry = new THREE.PlaneGeometry(planeWidth, planeHeight);
                const planeMaterial = new THREE.MeshBasicMaterial({
                    map: imgTexture,
                    side: THREE.DoubleSide,
                    transparent: true
                });
                imageMesh = new THREE.Mesh(planeGeometry, planeMaterial);
                imageMesh.visible = isShowingImage; // Obey current toggle state
                scene.add(imageMesh);

                // Show the toggle button now that we have an image
                toggleView.style.display = 'flex';

                geometry.attributes.color.needsUpdate = true;
                currentShape = 'image';
                currentTarget = targetPositions;
                statusText.innerText = "Shape changed to: IMAGE HOLOGRAM";
            } else {
                statusText.innerText = "Error: Image was empty or transparent.";
            }
        };
        img.src = event.target.result;
    };
    reader.readAsDataURL(file);
});



// ---------------------------------------------------------
// 1. THREE.JS SETUP
// ---------------------------------------------------------

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.z = 200;

const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
container.appendChild(renderer.domElement);

// Handle Resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

// Particles System
const particleCount = 2000;
let geometry = new THREE.BufferGeometry();
let positions = new Float32Array(particleCount * 3);
let currentTarget = new Float32Array(particleCount * 3);

// Shaders for glowing particles
const vertexShader = `
    attribute vec3 color;
    attribute float size;
    varying vec3 vColor;
    void main() {
        vColor = color;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * (300.0 / -mvPosition.z);
        gl_Position = projectionMatrix * mvPosition;
    }
`;

const fragmentShader = `
    varying vec3 vColor;
    void main() {
        float distance = length(gl_PointCoord - vec2(0.5));
        if (distance > 0.5) discard;
        float alpha = 1.0 - (distance * 2.0);
        gl_FragColor = vec4(vColor, alpha);
    }
`;

// Sizes & Colors arrays
const sizes = new Float32Array(particleCount);
const colors = new Float32Array(particleCount * 3);
for (let i = 0; i < particleCount; i++) {
    sizes[i] = Math.random() * 2 + 1; // Size variance
    colors[i * 3] = particleColor.r;
    colors[i * 3 + 1] = particleColor.g;
    colors[i * 3 + 2] = particleColor.b;
}

geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

const material = new THREE.ShaderMaterial({
    uniforms: {
        color: { value: new THREE.Color(0xffffff) },
    },
    vertexShader: vertexShader,
    fragmentShader: fragmentShader,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
});

const particlesMesh = new THREE.Points(geometry, material);
scene.add(particlesMesh);

let imageMesh = null; // To hold the original 2D image plane


// ---------------------------------------------------------
// 2. SHAPE GENERATORS
// ---------------------------------------------------------

const Shapes = {
    sphere: () => {
        let arr = new Float32Array(particleCount * 3);
        const radius = 60;
        for (let i = 0; i < particleCount; i++) {
            const u = Math.random();
            const v = Math.random();
            const theta = u * 2.0 * Math.PI;
            const phi = Math.acos(2.0 * v - 1.0);

            arr[i * 3] = radius * Math.sin(phi) * Math.cos(theta);     // x
            arr[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);   // y
            arr[i * 3 + 2] = radius * Math.cos(phi);                     // z
        }
        return arr;
    },
    heart: () => {
        let arr = new Float32Array(particleCount * 3);
        const scale = 3;
        for (let i = 0; i < particleCount; i++) {
            const t = Math.random() * Math.PI * 2;
            const rOffset = (Math.random() - 0.5) * 5; // Thickness thickness

            const x = 16 * Math.pow(Math.sin(t), 3);
            const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);

            arr[i * 3] = (x * scale) + rOffset;     // x
            arr[i * 3 + 1] = (y * scale) + rOffset;   // y
            arr[i * 3 + 2] = (Math.random() - 0.5) * 20; // z (flattened)
        }
        return arr;
    },
    saturn: () => {
        let arr = new Float32Array(particleCount * 3);
        const radius = 30;
        for (let i = 0; i < particleCount; i++) {
            if (i < particleCount * 0.4) {
                // Planet Core
                const u = Math.random(), v = Math.random();
                const theta = u * 2.0 * Math.PI, phi = Math.acos(2.0 * v - 1.0);
                arr[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
                arr[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
                arr[i * 3 + 2] = radius * Math.cos(phi);
            } else {
                // Rings
                const r = 50 + Math.random() * 30; // Ring inner/outer
                const theta = Math.random() * Math.PI * 2;
                arr[i * 3] = r * Math.cos(theta);
                arr[i * 3 + 1] = (Math.random() - 0.5) * 4; // Flat ring Y
                arr[i * 3 + 2] = r * Math.sin(theta) + (Math.random() - 0.5) * 10; // Tilted Z later
            }
        }
        return arr;
    },
    fireworks: () => {
        let arr = new Float32Array(particleCount * 3);
        // Random bursts
        const burstCount = 5;
        const ptsPerBurst = particleCount / burstCount;

        for (let b = 0; b < burstCount; b++) {
            const centerX = (Math.random() - 0.5) * 150;
            const centerY = (Math.random() - 0.5) * 150;
            const centerZ = (Math.random() - 0.5) * 100;

            for (let i = 0; i < ptsPerBurst; i++) {
                const idx = (b * ptsPerBurst + i) * 3;
                const r = Math.random() * 40;
                const theta = Math.random() * Math.PI * 2;
                const phi = Math.acos(2.0 * Math.random() - 1.0);

                arr[idx] = centerX + r * Math.sin(phi) * Math.cos(theta);
                arr[idx + 1] = centerY + r * Math.sin(phi) * Math.sin(theta);
                arr[idx + 2] = centerZ + r * Math.cos(phi);
            }
        }
        return arr;
    },
    car: () => {
        let arr = new Float32Array(particleCount * 3);
        for (let i = 0; i < particleCount; i++) {
            let x, y, z;
            const rand = i / particleCount;

            if (rand < 0.5) {
                // Deepal S05 Main Body
                x = (Math.random() - 0.5) * 120; // Length
                y = (Math.random() - 0.5) * 20 - 10; // Height (lower half)
                z = (Math.random() - 0.5) * 50; // Width
            } else if (rand < 0.8) {
                // Sleek Fastback Cabin
                const cabinU = Math.random();
                x = (cabinU - 0.5) * 70 - 10; // Shifted backward
                y = (Math.random() * 20) + 0; // Top half

                // Slope width based on height
                const zWidth = 40 * (1 - (y / 50));
                z = (Math.random() - 0.5) * zWidth;

                // Sloped windshield and hatch
                if (x > 10) x -= y * 0.8;
                else if (x < -10) x += y * 0.5;
            } else {
                // Wheels
                const wRand = (rand - 0.8) / 0.2;
                const wheelRadius = 14;
                const theta = Math.random() * Math.PI * 2;
                const cy = -15;
                let cx = 0, cz = 0;

                if (wRand < 0.25) { cx = 40; cz = 25; }       // FR
                else if (wRand < 0.5) { cx = 40; cz = -25; }  // FL
                else if (wRand < 0.75) { cx = -40; cz = 25; } // RR
                else { cx = -40; cz = -25; }                  // RL

                x = cx + Math.cos(theta) * wheelRadius;
                y = cy + Math.sin(theta) * wheelRadius;
                z = cz + (Math.random() - 0.5) * 6; // Wheel thickness
            }

            arr[i * 3] = x;
            arr[i * 3 + 1] = y;
            arr[i * 3 + 2] = z;
        }
        return arr;
    },
    image: () => {
        // Dummy fallback generator; the actual math is handled dynamically by file upload
        return currentTarget;
    }
}

// Initial Shape
currentTarget = Shapes.sphere();
for (let i = 0; i < positions.length; i++) positions[i] = currentTarget[i];


// ---------------------------------------------------------
// 3. MEDIAPIPE HAND TRACKING & GESTURE LOGIC
// ---------------------------------------------------------

function changeShape(shapeName) {
    if (currentShape !== shapeName) {
        currentShape = shapeName;
        currentTarget = Shapes[shapeName]();
        statusText.innerText = `Shape changed to: ${shapeName.toUpperCase()}`;

        // Reset colors to default blue if we are leaving the Custom Image mode
        if (shapeName !== 'image') {
            const arr = geometry.attributes.color.array;
            for (let i = 0; i < particleCount; i++) {
                arr[i * 3] = particleColor.r;
                arr[i * 3 + 1] = particleColor.g;
                arr[i * 3 + 2] = particleColor.b;
            }
            geometry.attributes.color.needsUpdate = true;
        }

        // Flash color on change (if not image)
        if (shapeName !== 'image') {
            const tc = new THREE.Color().setHSL(Math.random(), 1.0, 0.5);
            tweenColors(tc);
        }
    }
}

function tweenColors(targetColor) {
    const arr = geometry.attributes.color.array;
    for (let i = 0; i < particleCount; i++) {
        // Fast instant change for now, could be tweened
        arr[i * 3] = targetColor.r;
        arr[i * 3 + 1] = targetColor.g;
        arr[i * 3 + 2] = targetColor.b;
    }
    geometry.attributes.color.needsUpdate = true;
}

function calculateDistance(p1, p2) {
    return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
}

function onResults(results) {
    // Draw Camera feedback
    canvasCtx.save();
    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
    canvasCtx.drawImage(results.image, 0, 0, canvasElement.width, canvasElement.height);

    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        statusText.innerText = "Hand Detected!";
        const landmarks = results.multiHandLandmarks[0]; // Just use first hand

        // Draw Hand on overlay
        drawConnectors(canvasCtx, landmarks, HAND_CONNECTIONS, { color: '#00FF00', lineWidth: 2 });
        drawLandmarks(canvasCtx, landmarks, { color: '#FF0000', lineWidth: 1, radius: 2 });

        // --- HAND CENTER FOR ROTATION ---
        // Landmark 9 is the middle finger base, roughly center of palm
        handCenter.x = landmarks[9].x - 0.5; // -0.5 to 0.5
        handCenter.y = landmarks[9].y - 0.5;

        // Invert X because camera is mirrored, and Y maps to X rotation
        targetRotationY = handCenter.x * Math.PI;
        targetRotationX = handCenter.y * (Math.PI / 2);

        // --- GESTURE RECOGNITION ---

        const thumbTip = landmarks[4];
        const indexTip = landmarks[8];
        const middleTip = landmarks[12];
        const ringTip = landmarks[16];
        const pinkyTip = landmarks[20];

        const wrist = landmarks[0];

        // 1. PINCH DETECTION (Thumb to Index)
        const thumbIndexDist = calculateDistance(thumbTip, indexTip);
        if (thumbIndexDist < 0.05) {
            isPinching = true;
            // Map the movement of the pinched fingers across screen (Y axis) to Zoom scale
            pinchDistance = (0.5 - indexTip.y) * 2; // -1 to 1 roughly
        } else {
            isPinching = false;
        }

        // 2. FINGER COUNTING (Simple heuristic: tip Y is higher than joint Y)
        const isIndexUp = indexTip.y < landmarks[6].y;
        const isMiddleUp = middleTip.y < landmarks[10].y;
        const isRingUp = ringTip.y < landmarks[14].y;
        const isPinkyUp = pinkyTip.y < landmarks[18].y;

        const openFingers = [isIndexUp, isMiddleUp, isRingUp, isPinkyUp].filter(Boolean).length;

        // Debounce simple shape changes based on holding a pose
        if (!isPinching) {
            if (openFingers === 4) {
                changeShape('sphere');
            } else if (openFingers === 2 && isIndexUp && isMiddleUp) {
                // Peace sign
                changeShape('fireworks');
            } else if (openFingers === 2 && isIndexUp && isPinkyUp) {
                // Rock ON / I love you
                changeShape('heart');
            } else if (openFingers === 0) {
                // Fist - Deepal S05 Car Model
                changeShape('car');
            }
        }

    } else {
        statusText.innerText = "Waiting for hand...";
        isPinching = false;
    }
    canvasCtx.restore();
}

const hands = new Hands({
    locateFile: (file) => {
        return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
    }
});

hands.setOptions({
    maxNumHands: 1,
    modelComplexity: 1,
    minDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5
});
hands.onResults(onResults);

const cameraMP = new Camera(videoElement, {
    onFrame: async () => {
        await hands.send({ image: videoElement });
    },
    width: 640,
    height: 480
});
cameraMP.start().then(() => {
    statusText.innerText = "Camera Started. Show your hand!";
});


// ---------------------------------------------------------
// 4. ANIMATION LOOP
// ---------------------------------------------------------
let time = 0;

function animate() {
    requestAnimationFrame(animate);

    time += 0.01;
    const posAttribute = geometry.attributes.position;
    const currentPositions = posAttribute.array;

    // LERP to target positions
    const lerpFactor = 0.05; // Speed of morphing

    // Scale factor based on Pinch
    let scaleMultiplier = 1.0;
    if (isPinching) {
        // Exaggerate scale based on Y position of pinch
        scaleMultiplier = 1.0 + (pinchDistance * 2.0);
        // Clamp it safely
        scaleMultiplier = Math.max(0.2, Math.min(scaleMultiplier, 3.0));
    }

    for (let i = 0; i < particleCount * 3; i += 3) {
        if (!isEngineRunning) {
            // Engine Stopped: Particles drift down and dissolve
            currentPositions[i] += ((Math.random() - 0.5) * 50 - currentPositions[i]) * 0.02;     // Drift X
            currentPositions[i + 1] += (-200 - currentPositions[i + 1]) * 0.01;                       // Fall Y
            currentPositions[i + 2] += ((Math.random() - 0.5) * 50 - currentPositions[i + 2]) * 0.02; // Drift Z
        } else {
            // Normal Logic: Interpolate towards target shape
            for (let offset = 0; offset < 3; offset++) {
                const idx = i + offset;
                const targetVal = currentTarget[idx] * scaleMultiplier;
                currentPositions[idx] += (targetVal - currentPositions[idx]) * lerpFactor;

                if (currentShape === 'fireworks') {
                    currentPositions[idx] += (Math.random() - 0.5) * 1.5;
                } else {
                    if (idx % 3 === 0) currentPositions[idx] += Math.sin(time + idx) * 0.2;
                    if (idx % 3 === 1) currentPositions[idx] += Math.cos(time + idx) * 0.2;
                }
            }
        }
    }

    // Apply scale to Image Mesh too
    if (imageMesh) {
        imageMesh.scale.set(scaleMultiplier, scaleMultiplier, scaleMultiplier);
    }

    posAttribute.needsUpdate = true;

    // Interactive Rotation based on Hand Tracking
    // Lerp rotation to the target
    particlesMesh.rotation.x += (targetRotationX - particlesMesh.rotation.x) * 0.1;
    particlesMesh.rotation.y += (targetRotationY - particlesMesh.rotation.y) * 0.1;

    if (imageMesh) {
        imageMesh.rotation.x += (targetRotationX - imageMesh.rotation.x) * 0.1;
        imageMesh.rotation.y += (targetRotationY - imageMesh.rotation.y) * 0.1;
    }

    renderer.render(scene, camera);
}

animate();
