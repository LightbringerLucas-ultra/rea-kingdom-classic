// Hardware path for the Classic water material. Canvas2D supplies the completed
// scene from the preceding frame, including foliage in front of the shoreline.
(() => {
  'use strict';
  const fragment = `precision highp float;
  uniform sampler2D previousFrame,coarseMap,fineMap;
  uniform vec2 bufferSize,crop,scroll;
  uniform float windowTop,windowHeight,rain;
  uniform vec4 water;
  uniform vec3 ambient;
  void main(){
    vec2 pos=vec2(gl_FragCoord.x+crop.x,windowHeight-gl_FragCoord.y+windowTop+crop.y);
    vec2 uv=vec2(pos.x/512.,(pos.y-180.)/64.);
    float waveU=4.*(uv.x+.5*uv.y)/(1.+uv.y);
    vec2 coarse=texture2D(coarseMap,vec2(waveU+scroll.x,uv.y)).rg;
    vec2 fine=texture2D(fineMap,vec2(waveU+scroll.y,uv.y)).rg;
    float fastAmplitude=.2*(1.+rain);
    vec2 delta=(coarse-.5)*(.3*(1.-rain))+(fine-.5)*fastAmplitude;
    vec2 source=mod(floor(vec2(pos.x,(.28+.35*uv.y)*256.)+16.*delta),vec2(512.,256.));
    source=clamp(vec2(source.x,255.-source.y)-crop,vec2(0.),bufferSize-1.);
    vec3 reflection=texture2D(previousFrame,(source+.5)/bufferSize).rgb;
    float colorMix=clamp((uv.y+.2)*water.a+delta.y*min(.2,fastAmplitude),0.,1.);
    vec3 base=mix(reflection,ambient*.5,.8*rain);
    vec3 light=mix(base,water.rgb,colorMix)+ambient*(.4*(1.-rain)*step(.9,coarse.g*fine.g));
    float alpha=clamp(8.*uv.y,0.,1.)*step(.4,20.*uv.y-coarse.r*fine.g);
    gl_FragColor=vec4(clamp(light,0.,1.)*alpha,alpha);
  }`;
  globalThis.createClassicWaterGPU = function(width,height,depth,maps) {
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=depth;
    const gl=canvas.getContext('webgl',{alpha:true,antialias:false,depth:false,stencil:false,
      premultipliedAlpha:true,preserveDrawingBuffer:true});
    if(!gl)return null;
    const program=gl.createProgram();
    function attach(type,source){
      const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
      gl.attachShader(program,s);gl.deleteShader(s);
    }
    attach(gl.VERTEX_SHADER,'attribute vec2 position;void main(){gl_Position=vec4(position,0.,1.);}');
    attach(gl.FRAGMENT_SHADER,fragment);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteProgram(program);return null;}
    gl.useProgram(program);
    const positions=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,positions);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const vertex=gl.getAttribLocation(program,'position');
    gl.vertexAttribPointer(vertex,2,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(vertex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
    const uniforms=Object.fromEntries(['previousFrame','coarseMap','fineMap','bufferSize','crop',
      'scroll','windowTop','windowHeight','rain','water','ambient'].map(n=>[n,gl.getUniformLocation(program,n)]));
    const textures=[];
    for(const [unit,name] of ['previousFrame','coarseMap','fineMap'].entries()){
      const tex=gl.createTexture();textures.push(tex);
      gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,tex);
      for(const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,param,gl.NEAREST);
      for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,param,unit?gl.REPEAT:gl.CLAMP_TO_EDGE);
      if(unit){
        const {width:w,height:h,rgb}=maps[unit-1];
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,w,h,0,gl.RGB,gl.UNSIGNED_BYTE,rgb);
      }else{
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      }
      gl.uniform1i(uniforms[name],unit);
    }
    gl.disable(gl.BLEND);gl.disable(gl.DITHER);
    gl.uniform2f(uniforms.bufferSize,width,height);
    gl.uniform1f(uniforms.windowHeight,depth);
    gl.activeTexture(gl.TEXTURE0);
    return {
      capture(field){gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,field);},
      paint(ctx,top,geom,mat){
        if(gl.isContextLost())return false;
        gl.uniform2f(uniforms.crop,geom.cropX,geom.cropY);
        gl.uniform2f(uniforms.scroll,mat.slow,mat.fast);
        gl.uniform1f(uniforms.windowTop,top);gl.uniform1f(uniforms.rain,mat.rain);
        gl.uniform4fv(uniforms.water,mat.color);
        gl.uniform3f(uniforms.ambient,mat.ambient[0],mat.ambient[1],mat.ambient[2]);
        gl.drawArrays(gl.TRIANGLES,0,3);
        ctx.drawImage(canvas,0,top);
        return true;
      },
      dispose(){
        textures.forEach(t=>gl.deleteTexture(t));gl.deleteBuffer(positions);gl.deleteProgram(program);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    };
  };
})();
