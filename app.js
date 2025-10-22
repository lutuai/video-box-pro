// FFmpeg 实例
let ffmpeg = null;
let isFFmpegLoaded = false;
let currentFile = null;
let audioBlob = null;

// DOM 元素
const loadingSection = document.getElementById('loadingSection');
const loadingText = document.getElementById('loadingText');
const loadingHint = document.getElementById('loadingHint');
const dropZone = document.getElementById('dropZone');
const fileInput = document.getElementById('fileInput');
const selectFileBtn = document.getElementById('selectFileBtn');
const fileInfo = document.getElementById('fileInfo');
const fileName = document.getElementById('fileName');
const fileSize = document.getElementById('fileSize');
const removeFileBtn = document.getElementById('removeFileBtn');
const statusSection = document.getElementById('statusSection');
const statusText = document.getElementById('statusText');
const statusPercent = document.getElementById('statusPercent');
const progressFill = document.getElementById('progressFill');
const statusMessage = document.getElementById('statusMessage');
const resultSection = document.getElementById('resultSection');
const audioPlayer = document.getElementById('audioPlayer');
const downloadBtn = document.getElementById('downloadBtn');
const extractAnotherBtn = document.getElementById('extractAnotherBtn');
const errorSection = document.getElementById('errorSection');
const errorMessage = document.getElementById('errorMessage');
const retryBtn = document.getElementById('retryBtn');

// 初始化
document.addEventListener('DOMContentLoaded', () => {
    initializeFFmpeg();
    setupEventListeners();
});

// 初始化 FFmpeg
async function initializeFFmpeg(retryCount = 0) {
    const maxRetries = 3;
    
    try {
        // 检查是否已经加载
        if (isFFmpegLoaded) {
            loadingSection.style.display = 'none';
            dropZone.style.display = 'block';
            return;
        }
        
        loadingText.textContent = `正在加载 FFmpeg 组件...${retryCount > 0 ? ` (重试 ${retryCount}/${maxRetries})` : ''}`;
        loadingHint.textContent = '首次使用需要下载约 30MB 文件，请稍候...';
        
        console.log('开始加载 FFmpeg...', retryCount > 0 ? `(重试 ${retryCount})` : '');
        
        // 检查必要的库是否已加载
        if (typeof FFmpegWASM === 'undefined' || typeof FFmpegUtil === 'undefined') {
            throw new Error('FFmpeg 库未正确加载，请检查网络连接');
        }
        
        const { FFmpeg } = FFmpegWASM;
        const { toBlobURL } = FFmpegUtil;
        
        ffmpeg = new FFmpeg();
        
        // 监听日志
        ffmpeg.on('log', ({ message }) => {
            console.log('[FFmpeg]', message);
        });
        
        // 监听进度
        ffmpeg.on('progress', ({ progress }) => {
            const percent = Math.round(progress * 100);
            updateProgress(percent, '正在提取音频...');
        });
        
        // 尝试多个 CDN 源
        const cdnUrls = [
            'https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd',
            'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd',
            'https://cdn.bootcdn.net/ajax/libs/@ffmpeg/core/0.12.6/umd'
        ];
        
        let loadError = null;
        
        for (let i = 0; i < cdnUrls.length; i++) {
            try {
                const baseURL = cdnUrls[i];
                loadingHint.textContent = `正在从 CDN ${i + 1}/${cdnUrls.length} 下载...`;
                
                console.log(`尝试从 ${baseURL} 加载...`);
                
                const coreURL = await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript');
                const wasmURL = await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm');
                
                await Promise.race([
                    ffmpeg.load({ coreURL, wasmURL }),
                    new Promise((_, reject) => 
                        setTimeout(() => reject(new Error('加载超时')), 60000)
                    )
                ]);
                
                // 加载成功
                loadError = null;
                break;
            } catch (error) {
                console.error(`从 ${cdnUrls[i]} 加载失败:`, error);
                loadError = error;
                if (i < cdnUrls.length - 1) {
                    loadingHint.textContent = `CDN ${i + 1} 加载失败，尝试下一个...`;
                    await new Promise(resolve => setTimeout(resolve, 1000));
                }
            }
        }
        
        if (loadError) {
            throw loadError;
        }
        
        isFFmpegLoaded = true;
        console.log('✓ FFmpeg 加载完成');
        
        loadingText.textContent = '加载完成！';
        loadingHint.textContent = '准备就绪，可以开始使用了';
        
        // 延迟显示上传区域
        setTimeout(() => {
            loadingSection.style.display = 'none';
            dropZone.style.display = 'block';
        }, 500);
        
    } catch (error) {
        console.error('FFmpeg 初始化失败:', error);
        
        // 如果还有重试机会，自动重试
        if (retryCount < maxRetries) {
            loadingText.textContent = '加载失败，正在重试...';
            loadingHint.textContent = error.message || '请稍候...';
            
            setTimeout(() => {
                initializeFFmpeg(retryCount + 1);
            }, 2000);
        } else {
            // 重试次数用完，显示错误
            loadingSection.style.display = 'none';
            dropZone.style.display = 'block';
            showError(`FFmpeg 初始化失败：${error.message || '未知错误'}。请检查网络连接并刷新页面重试。`);
        }
    }
}

// 设置事件监听器
function setupEventListeners() {
    // 点击选择文件
    selectFileBtn.addEventListener('click', () => {
        fileInput.click();
    });
    
    // 文件选择
    fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            handleFile(file);
        }
    });
    
    // 拖拽事件
    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('dragover');
    });
    
    dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('dragover');
    });
    
    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('dragover');
        const file = e.dataTransfer.files[0];
        if (file) {
            handleFile(file);
        }
    });
    
    // 移除文件
    removeFileBtn.addEventListener('click', () => {
        resetApp();
    });
    
    // 下载音频
    downloadBtn.addEventListener('click', () => {
        downloadAudio();
    });
    
    // 提取另一个视频
    extractAnotherBtn.addEventListener('click', () => {
        resetApp();
    });
    
    // 重试
    retryBtn.addEventListener('click', () => {
        if (currentFile) {
            hideError();
            processVideo(currentFile);
        } else if (!isFFmpegLoaded) {
            // 如果 FFmpeg 还未加载，重试加载
            hideError();
            dropZone.style.display = 'none';
            loadingSection.style.display = 'block';
            initializeFFmpeg();
        } else {
            hideError();
        }
    });
}

// 处理文件
function handleFile(file) {
    // 验证文件类型
    if (!file.type.startsWith('video/')) {
        showError('请选择视频文件！');
        return;
    }
    
    // 验证文件大小（限制为 500MB）
    const maxSize = 500 * 1024 * 1024;
    if (file.size > maxSize) {
        showError('文件太大！请选择小于 500MB 的视频文件。');
        return;
    }
    
    currentFile = file;
    
    // 显示文件信息
    fileName.textContent = file.name;
    fileSize.textContent = formatFileSize(file.size);
    
    dropZone.style.display = 'none';
    fileInfo.style.display = 'flex';
    
    // 开始处理
    processVideo(file);
}

// 处理视频
async function processVideo(file) {
    if (!isFFmpegLoaded) {
        showError('FFmpeg 还未加载完成，请稍后再试。');
        return;
    }
    
    try {
        hideError();
        hideResult();
        showStatus('准备处理视频...', 0);
        
        // 读取文件
        updateStatus('读取视频文件...', 10);
        const { fetchFile } = FFmpegUtil;
        await ffmpeg.writeFile('input.mp4', await fetchFile(file));
        
        // 提取音频
        updateStatus('正在提取音频...', 20);
        statusMessage.textContent = '这可能需要一些时间，请耐心等待...';
        
        // FFmpeg 命令：提取音频并转换为 MP3
        // -i input.mp4: 输入文件
        // -vn: 不处理视频
        // -acodec libmp3lame: 使用 MP3 编码器
        // -q:a 2: 音质设置（0-9，2 为高质量）
        await ffmpeg.exec(['-i', 'input.mp4', '-vn', '-acodec', 'libmp3lame', '-q:a', '2', 'output.mp3']);
        
        // 读取输出文件
        updateStatus('生成音频文件...', 90);
        const data = await ffmpeg.readFile('output.mp3');
        
        // 创建 Blob
        audioBlob = new Blob([data.buffer], { type: 'audio/mpeg' });
        const audioUrl = URL.createObjectURL(audioBlob);
        
        // 显示结果
        audioPlayer.src = audioUrl;
        
        updateStatus('完成！', 100);
        statusMessage.textContent = '音频提取成功！';
        
        // 延迟显示结果
        setTimeout(() => {
            hideStatus();
            showResult();
        }, 800);
        
        // 清理 FFmpeg 文件
        try {
            await ffmpeg.deleteFile('input.mp4');
            await ffmpeg.deleteFile('output.mp3');
        } catch (e) {
            console.log('清理临时文件时出错:', e);
        }
        
    } catch (error) {
        console.error('处理视频时出错:', error);
        hideStatus();
        showError('处理视频时出错：' + error.message);
    }
}

// 下载音频
function downloadAudio() {
    if (!audioBlob) return;
    
    const url = URL.createObjectURL(audioBlob);
    const a = document.createElement('a');
    a.href = url;
    
    // 生成文件名（原文件名 + _audio.mp3）
    const originalName = currentFile.name.replace(/\.[^/.]+$/, '');
    a.download = `${originalName}_audio.mp3`;
    
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

// 更新状态
function updateStatus(text, percent) {
    statusText.textContent = text;
    statusPercent.textContent = `${percent}%`;
    progressFill.style.width = `${percent}%`;
}

// 更新进度
function updateProgress(percent, text) {
    if (percent > 20 && percent < 90) {
        updateStatus(text, percent);
    }
}

// 显示/隐藏状态
function showStatus(text, percent) {
    updateStatus(text, percent);
    statusSection.style.display = 'block';
}

function hideStatus() {
    statusSection.style.display = 'none';
}

// 显示/隐藏结果
function showResult() {
    resultSection.style.display = 'block';
}

function hideResult() {
    resultSection.style.display = 'none';
}

// 显示/隐藏错误
function showError(message) {
    errorMessage.textContent = message;
    errorSection.style.display = 'block';
}

function hideError() {
    errorSection.style.display = 'none';
}

// 重置应用
function resetApp() {
    currentFile = null;
    audioBlob = null;
    fileInput.value = '';
    
    dropZone.style.display = 'block';
    fileInfo.style.display = 'none';
    
    hideStatus();
    hideResult();
    hideError();
    
    // 释放音频 URL
    if (audioPlayer.src) {
        URL.revokeObjectURL(audioPlayer.src);
        audioPlayer.src = '';
    }
}

// 格式化文件大小
function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

