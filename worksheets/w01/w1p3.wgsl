struct VSOut {
    @builtin(position)
    position: vec4f,
@location(0)
    color: vec3f,
};
@vertex
fn main_vs(@location(0)inputPosition: vec2f, @location(1) inputColor: vec3f) -> VSOut {
    var vertexShaderOutput: VSOut;
    vertexShaderOutput.position = vec4f(inputPosition, 0.0, 1.0);
    vertexShaderOutput.color = inputColor;
    return vertexShaderOutput;
}
@fragment
fn main_fs(@location(0)inputColor: vec3f) -> @location(0) vec4f {
    return vec4f(inputColor, 1.0);
}
