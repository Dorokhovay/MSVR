'use strict';

let gl;                         
let surface;                    
let shProgramWebCam;   
let shProgram;                  
let spaceball;                  
let stereoCam;                  

let iTextureWebCam = null;
let phoneRotationMatrix = m4.identity();
let video;

let soundSphere;
let audioCtx;
let source;
let panner;
let filter;

let angle = 0;
let soundX = 0;
let soundZ = 0;
let orbitRadius = 2.5;
let isDragging = false;
let sphereVisible = false;


function startAudio() {
    sphereVisible = true;

    soundX = 2.5;
    soundZ = 0;

    audioCtx = new (window.AudioContext || window.webkitAudioContext)();

    const audio = new Audio("ChancePena-Montana.mp3"); 
    audio.loop = true;

    source = audioCtx.createMediaElementSource(audio);

    // Panner (позиція в 3D)
    panner = audioCtx.createPanner();
    panner.panningModel = "HRTF";
    panner.distanceModel = "inverse";

    // PEAK FILTER
    filter = audioCtx.createBiquadFilter();
    filter.type = "peaking";
    filter.frequency.value = 1500; // Hz
    filter.Q.value = 5;
    filter.gain.value = 20; // підсилення

    // з'єднання (спочатку без фільтра)
    source.connect(panner);
    panner.connect(audioCtx.destination);

    audio.play();
}

function toggleFilter(enabled) {
    if (!source || !panner) return; 

    source.disconnect();
    panner.disconnect();

    if (enabled) {
        source.connect(filter);
        filter.connect(panner);
    } else {
        source.connect(panner);
    }

    panner.connect(audioCtx.destination);
}

function initSensor() {
    const socket = new WebSocket("ws://192.168.0.102:8080");

    socket.onmessage = function(event) {
        const data = JSON.parse(event.data);

        if (!data.payload) return;

        let last = data.payload[data.payload.length - 1];

        // iOS orientation як rotation_vector
        if (last.name === "orientation" && last.values) {
            let v = last.values;

            // rotation_vector = quaternion (Android-style)
            let rotationVector = {
                x: v.qx,
                y: -v.qy,
                z: -v.qz,
                w: v.qw
            };

            let rv = [
                rotationVector.x,
                rotationVector.y,
                rotationVector.z,
                rotationVector.w
            ];

            phoneRotationMatrix = getRotationMatrixFromRotationVector(rv);
        }
    };
}


function getRotationMatrixFromRotationVector(rv) {
    let q0 = rv[3], q1 = rv[0], q2 = rv[1], q3 = rv[2];

    let sq_q1 = 2 * q1 * q1;
    let sq_q2 = 2 * q2 * q2;
    let sq_q3 = 2 * q3 * q3;

    let q1_q2 = 2 * q1 * q2;
    let q3_q0 = 2 * q3 * q0;

    let q1_q3 = 2 * q1 * q3;
    let q2_q0 = 2 * q2 * q0;

    let q2_q3 = 2 * q2 * q3;
    let q1_q0 = 2 * q1 * q0;

    return [
        1 - sq_q2 - sq_q3, q1_q2 - q3_q0,     q1_q3 + q2_q0,     0,
        q1_q2 + q3_q0,     1 - sq_q1 - sq_q3, q2_q3 - q1_q0,     0,
        q1_q3 - q2_q0,     q2_q3 + q1_q0,     1 - sq_q1 - sq_q2, 0,
        0, 0, 0, 1
    ];
}


// Constructor
function ShaderProgram(name, program) {
    this.name = name;
    this.prog = program;

    // Location of the vertex attribute variable in the shader program.
    this.iAttribVertex = -1;
    // Location of the texture coordinate attribute variable in the shader program.
    this.iAttribTexCoords = -1;
    // Location of the uniform specifying a color for the primitive.
    this.iColor = -1;
    // Location of the uniform matrix representing the combined transformation.
    this.iModelViewProjectionMatrix = -1;
    // Location of the uniform matrix representing the modelview transformation
    this.iModelViewMatrix = -1;

    this.iSampler = -1;

    this.Use = function() {
        gl.useProgram(this.prog);
    }
}

function draw() { 
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // PATH ZERO: DRAW ZERO PARALLAX WEBCAM
    if (video && video.readyState === video.HAVE_ENOUGH_DATA) {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, video);
    }

    shProgramWebCam.Use();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, iTextureWebCam);
    gl.uniform1i(shProgramWebCam.iSampler, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // === SOUND POSITION UPDATE ===
    let x = soundX;
    let z = soundZ;

    if (panner) {
        panner.positionX.value = x;
        panner.positionY.value = 0;
        panner.positionZ.value = z;
    }

    shProgram.Use();

    let modelView = m4.multiply(phoneRotationMatrix, spaceball.getViewMatrix());

    let rotateToPointZero = m4.axisRotation([0.707, 0.707, 0], 0.7);
    let translateToPointZero = m4.translation(0, 0, -12);

    const colorPolygon = new Float32Array([0.3, 0.6, 0.6, 0.9]);
    const colorEdge    = new Float32Array([0.8, 1.0, 1.0, 0.8]);

    // The FIRST PASS (for the left eye)
    let projLeft = stereoCam.calcLeftFrustum();
    gl.uniformMatrix4fv(shProgram.iProjectionMatrix, false, projLeft);

    let translateLeftEye = m4.translation(stereoCam.eyeSeparation/2, 0, 0);

    let mv0 = m4.multiply(rotateToPointZero, modelView);
    let mv1 = m4.multiply(translateLeftEye, mv0);
    let mv2 = m4.multiply(translateToPointZero, mv1);

    gl.uniformMatrix4fv(shProgram.iModelViewMatrix, false, mv2);

    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1, 0);

    gl.colorMask(true, false, false, true);

    // surface
    gl.uniform4fv(shProgram.iColor, colorPolygon);
    surface.Draw();

    gl.uniform4fv(shProgram.iColor, colorEdge);
    surface.DrawWireframe();

    // sphere (sound source)
    if (sphereVisible && panner) {
        let translateSound = m4.translation(x, 0, z);
        let mvSphere = m4.multiply(translateSound, mv2);

        gl.uniformMatrix4fv(shProgram.iModelViewMatrix, false, mvSphere);
        gl.uniform4fv(shProgram.iColor, new Float32Array([1, 0, 0, 1]));
        soundSphere.Draw(60);
    }

    // The SECOND PASS (for the right eye)
    gl.clear(gl.DEPTH_BUFFER_BIT);

    let projRight = stereoCam.calcRightFrustum();
    gl.uniformMatrix4fv(shProgram.iProjectionMatrix, false, projRight);

    let translateRightEye = m4.translation(-stereoCam.eyeSeparation/2, 0, 0);

    mv0 = m4.multiply(rotateToPointZero, modelView);
    mv1 = m4.multiply(translateRightEye, mv0);
    mv2 = m4.multiply(translateToPointZero, mv1);

    gl.uniformMatrix4fv(shProgram.iModelViewMatrix, false, mv2);

    gl.colorMask(false, true, true, true);

    // surface
    gl.uniform4fv(shProgram.iColor, colorPolygon);
    surface.Draw();

    gl.uniform4fv(shProgram.iColor, colorEdge);
    surface.DrawWireframe();

    // sphere
    if (sphereVisible && panner) {
        let translateSound = m4.translation(x, 0, z);
        let mvSphere = m4.multiply(translateSound, mv2);

        gl.uniformMatrix4fv(shProgram.iModelViewMatrix, false, mvSphere);
        gl.uniform4fv(shProgram.iColor, new Float32Array([1, 1, 1, 0.3]));
        soundSphere.Draw(60);
    }

    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.colorMask(true, true, true, true);
}

/* Initialize the WebGL context. Called from init() */
function initGL() {
    let prog = createProgram(gl, vertexShaderSource, fragmentShaderSource);
    shProgram = new ShaderProgram('Basic', prog);
    shProgram.Use();

    shProgram.iAttribVertex = gl.getAttribLocation(prog, "vertex");
    shProgram.iModelViewMatrix = gl.getUniformLocation(prog, "ModelViewMatrix");
    shProgram.iProjectionMatrix = gl.getUniformLocation(prog, "ProjectionMatrix");
    shProgram.iColor = gl.getUniformLocation(prog, "color");

    let progWebCam = createProgram(gl, vertexShaderWebCamSource, fragmentShaderWebCamSource);
    shProgramWebCam = new ShaderProgram('WebCam', progWebCam);
    shProgramWebCam.Use();

    shProgramWebCam.iSampler = gl.getUniformLocation(progWebCam, "video");

    surface = new Model('Cassini');
    surface.CreateCassiniSurface(60, 40);

    soundSphere = new Model("SoundSphere"); 
    soundSphere.CreateSphere();

    soundSphere.iIndexBuffer = null;
    
    // Initialize stereo camera
    stereoCam = new StereoCamera(
        0.7,     // decimeters
        14.0,   // decimeters
        1.3,    // aspect ratio of canvas
        0.4,    // radians
        8.0,    // decimeters
        100.0    // decimeters
    );

    gl.enable(gl.DEPTH_TEST);
}

function createProgram(gl, vShader, fShader) {
    let vsh = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vsh, vShader);
    gl.compileShader(vsh);
    if (!gl.getShaderParameter(vsh, gl.COMPILE_STATUS)) {
        throw new Error("Error in vertex shader:  " + gl.getShaderInfoLog(vsh));
    }
    let fsh = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fsh, fShader);
    gl.compileShader(fsh);
    if (!gl.getShaderParameter(fsh, gl.COMPILE_STATUS)) {
        throw new Error("Error in fragment shader:  " + gl.getShaderInfoLog(fsh));
    }
    let prog = gl.createProgram();
    gl.attachShader(prog, vsh);
    gl.attachShader(prog, fsh);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error("Link error in program:  " + gl.getProgramInfoLog(prog));
    }
    return prog;
}

function updateParameters() {
    const eyeSep = parseFloat(document.getElementById('eyeSeparation').value);
    const fov = parseFloat(document.getElementById('fov').value);
    const near = parseFloat(document.getElementById('nearClipping').value);
    const conv = parseFloat(document.getElementById('convergence').value);
    
    stereoCam.eyeSeparation = eyeSep;
    stereoCam.FOV = fov;
    stereoCam.nearClippingDistance = near;
    stereoCam.convergence = conv;
    
    draw();
}

/**
 * initialization function that will be called when the page has loaded
 */
function init() {
    let canvas;
    try {
        canvas = document.getElementById("webglcanvas");
        gl = canvas.getContext("webgl2");
        if (!gl) {
            throw "Browser does not support WebGL";
        }
    }
    catch (e) {
        document.querySelector("#canvas-holder").innerHTML =
            "<p>Sorry, could not get a WebGL graphics context.</p>";
        return;
    }
    try {
        initGL();  // initialize the WebGL graphics context
    }
    catch (e) {
        document.querySelector("#canvas-holder").innerHTML =
            "<p>Sorry, could not initialize the WebGL graphics context: " + e + "</p>";
        return;
    }

    canvas.addEventListener("mousedown", function(e) {
        if (!sphereVisible) return;

        isDragging = true;
    });

    canvas.addEventListener("mouseup", function() {
        isDragging = false;
    });

    canvas.addEventListener("mousemove", function(event) {
        if (!isDragging) return;

        let rect = canvas.getBoundingClientRect();

        let x = event.clientX - rect.left;
        let y = event.clientY - rect.top;

        let normX = (x / canvas.width) * 2 - 1;
        let normY = (y / canvas.height) * 2 - 1;


        let dx = normX;
        let dz = normY;

        let len = Math.sqrt(dx * dx + dz * dz);

        if (len > 0.001) {
            dx /= len;
            dz /= len;
        }

        soundX = dx * orbitRadius;
        soundZ = dz * orbitRadius;
    });

    video = document.createElement('video');
    video.autoplay = true;

    // Connect to video stream
    let constraints = {video: true};
    navigator.mediaDevices.getUserMedia(constraints).then(function (stream) {
        video.srcObject = stream;

        let track = stream.getVideoTracks()[0];
        let settings = track.getSettings();

        video.oncanplay = function () {
            console.log("Video object is ready to render frames");
            iTextureWebCam = CreateWebCamTexture(settings.width, settings.height);
        };

        // Fired when the browser has metadata (width, height, duration, etc.)
        video.onloadedmetadata = function () {
            console.log("Video object metadata is loaded:", video.videoWidth, video.videoHeight);
            video.play();
        };
    })
    .catch(function(err) {
        console.log(err.name + ": " + err.message);
    }
    );

    setInterval(draw, 50);

    spaceball = { getViewMatrix: () => m4.identity() };
    initSensor();
    draw();
}

function deg2rad(angle) {
    return angle * Math.PI / 180;
}