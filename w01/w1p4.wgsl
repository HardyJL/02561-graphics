struct Uniforms {
    offset: f32,
};
@group(0) @binding(0) var<uniform> uniforms: Uniforms;

struct VSOut {
    @builtin(position)
    position: vec4f,
    @location(0)
    color: vec3f,
};

@vertex
fn main_vs(@location(0)inputPosition: vec2f, @location(1) inputColor: vec3f) -> VSOut {
    var vertexShaderOutput: VSOut;
    let cosineOffset = cos(uniforms.offset);
    let sineOffset = sin(uniforms.offset);
    let rotatedPosition = vec2f(
        inputPosition.x * cosineOffset - inputPosition.y * sineOffset,
        inputPosition.x * sineOffset + inputPosition.y * cosineOffset
    );
    vertexShaderOutput.position = vec4f(rotatedPosition, 0.0, 1.0);
    vertexShaderOutput.color = inputColor;
    return vertexShaderOutput;
}

@fragment
fn main_fs(@location(0)inputColor: vec3f) -> @location(0) vec4f {
    return vec4f(inputColor, 1.0);
}
