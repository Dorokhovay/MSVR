function Model(name) {
    this.name = name;
    this.iVertexBuffer = gl.createBuffer();
    this.iIndexBuffer = gl.createBuffer();
    this.count = 0;
    this.type = gl.TRIANGLES;

    this.BufferData = function(vertices, indices) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.iVertexBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
        gl.vertexAttribPointer(shProgram.iAttribVertex, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(shProgram.iAttribVertex);

        if (indices) {
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.iIndexBuffer);
            gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
            this.count = indices.length;
        } else {
            this.count = vertices.length / 3;
        }
    }

    this.CreateSphere = function(steps = 20) {
        let vertices = [];

        for (let i = 0; i <= steps; i++) {
            let theta = i * Math.PI / steps;

            for (let j = 0; j <= steps; j++) {
                let phi = j * 2 * Math.PI / steps;

                let x = Math.sin(theta) * Math.cos(phi);
                let y = Math.cos(theta);
                let z = Math.sin(theta) * Math.sin(phi);

                vertices.push(x * 0.2, y * 0.2, z * 0.2);
            }
        }

        this.BufferData(new Float32Array(vertices));
    }

    this.Draw = function() {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.iVertexBuffer);
        gl.vertexAttribPointer(shProgram.iAttribVertex, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(shProgram.iAttribVertex);
        
        if (this.type === gl.TRIANGLES && this.iIndexBuffer) {
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.iIndexBuffer);
            gl.drawElements(this.type, this.count, gl.UNSIGNED_SHORT, 0);
        } else {
            gl.drawArrays(this.type, 0, this.count);
        }
    }

    this.DrawWireframe = function() {
        if (this.iIndexBuffer) {
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.iIndexBuffer);
            for (let p = 0; p < this.count; p += 3) {
                gl.drawElements(gl.LINE_LOOP, 3, gl.UNSIGNED_SHORT, p * 2);
            }
        }
    }

    
    this.CreateCassiniSurface = function(zSteps, uSteps) {
    let vertices = [];
    let indices = [];

    const a = 8;
    const zMin = -8 / 3;
    const zMax = 8 / 3;
    const scale = 0.15;

    // === ВЕРШИНИ ===
    for (let k = 0; k <= zSteps; k++) {
        let z = zMin + k * (zMax - zMin) / zSteps;
        let c = 3 * z;

        for (let i = 0; i <= uSteps; i++) {
            let u = i * 2 * Math.PI / uSteps;
            let cos2u = Math.cos(2 * u);
            let sin2u = Math.sin(2 * u);

            let inner = a ** 4 - (c ** 4) * (sin2u ** 2);
            let r = 0;

            if (inner >= 0) {
                r = Math.sqrt(c * c * cos2u + Math.sqrt(inner));
            }

            let x = scale * r * Math.cos(u);
            let y = scale * r * Math.sin(u);
            let zScaled = scale * z;

            vertices.push(x, y, zScaled);
        }
    }

    const rowSize = uSteps + 1;

    // === ІНДЕКСИ (трикутники) ===
    for (let k = 0; k < zSteps; k++) {
        for (let i = 0; i < uSteps; i++) {
            let a = k * rowSize + i;
            let b = a + 1;
            let c = (k + 1) * rowSize + i;
            let d = c + 1;

            indices.push(a, b, c);
            indices.push(b, d, c);
        }
    }

    this.BufferData(
        new Float32Array(vertices),
        new Uint16Array(indices)
    );
}
}