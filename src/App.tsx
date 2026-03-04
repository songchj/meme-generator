import React, {
  ChangeEvent,
  MouseEvent,
  TouchEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

type TextPosition = 'top' | 'center' | 'bottom';

interface MemeTextBlock {
  id: string;
  text: string;
  fontSize: number;
  position: TextPosition;
  fillColor: string;
  strokeColor: string;
  dragCenter: { x: number; y: number } | null;
}

interface MemeState {
  blocks: MemeTextBlock[];
  activeId: string;
}

let blockIdCounter = 1;

const createDefaultTextBlock = (): MemeTextBlock => {
  const id = String(blockIdCounter++);
  return {
    id,
    text: '',
    fontSize: 32,
    position: 'center',
    fillColor: '#ffffff',
    strokeColor: '#000000',
    dragCenter: null,
  };
};

const createDefaultMemeState = (): MemeState => {
  const block = createDefaultTextBlock();
  return {
    blocks: [block],
    activeId: block.id,
  };
};

interface LoadedImage {
  imageElement: HTMLImageElement;
  width: number;
  height: number;
}

const App: React.FC = () => {
  const [memeState, setMemeState] = useState<MemeState>(() =>
    createDefaultMemeState(),
  );
  const [loadedImage, setLoadedImage] = useState<LoadedImage | null>(null);
  const [isImageLoading, setIsImageLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const updateActiveBlock = (
    updater: (block: MemeTextBlock) => MemeTextBlock,
  ) => {
    setMemeState((prev) => {
      if (prev.blocks.length === 0) {
        const block = createDefaultTextBlock();
        return {
          blocks: [updater(block)],
          activeId: block.id,
        };
      }

      const activeIndex =
        prev.blocks.findIndex((b) => b.id === prev.activeId) || 0;

      const blocks = prev.blocks.map((block, index) =>
        index === activeIndex ? updater(block) : block,
      );

      return {
        ...prev,
        blocks,
        activeId: blocks[activeIndex].id,
      };
    });
  };

  const handleAddBlock = () => {
    setMemeState((prev) => {
      const newBlock = createDefaultTextBlock();
      return {
        blocks: [...prev.blocks, newBlock],
        activeId: newBlock.id,
      };
    });
  };

  const handleSelectBlock = (id: string) => {
    setMemeState((prev) => ({
      ...prev,
      activeId: id,
    }));
  };

  const handleRemoveBlock = (id: string) => {
    setMemeState((prev) => {
      const filtered = prev.blocks.filter((b) => b.id !== id);

      if (filtered.length === 0) {
        return createDefaultMemeState();
      }

      const nextActiveId =
        id === prev.activeId ? filtered[filtered.length - 1].id : prev.activeId;

      return {
        blocks: filtered,
        activeId: nextActiveId,
      };
    });
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    if (!file.type.startsWith('image/')) {
      window.alert('请选择图片文件（JPG/PNG/WebP 等）。');
      event.target.value = '';
      return;
    }

    const reader = new FileReader();
    setIsImageLoading(true);

    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        setLoadedImage({
          imageElement: img,
          width: img.naturalWidth || img.width,
          height: img.naturalHeight || img.height,
        });
        setIsImageLoading(false);
      };
      img.onerror = () => {
        setIsImageLoading(false);
        window.alert('图片加载失败，请尝试其他图片。');
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };

    reader.onerror = () => {
      setIsImageLoading(false);
      window.alert('读取文件失败，请重试。');
    };

    reader.readAsDataURL(file);
  };

  const handleTextChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    const value = event.target.value;
    updateActiveBlock((block) => ({
      ...block,
      text: value,
    }));
  };

  const handleFontSizeChange = (event: ChangeEvent<HTMLInputElement>) => {
    const next = Number(event.target.value);
    if (Number.isNaN(next)) {
      return;
    }
    updateActiveBlock((block) => ({
      ...block,
      fontSize: next,
    }));
  };

  const handlePositionChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const value = event.target.value as TextPosition;
    // 切换预设位置时，清空拖拽位置，回到自动布局
    updateActiveBlock((block) => ({
      ...block,
      position: value,
      dragCenter: null,
    }));
  };

  const handleFillColorChange = (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    updateActiveBlock((block) => ({
      ...block,
      fillColor: value,
    }));
  };

  const handleStrokeColorChange = (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    updateActiveBlock((block) => ({
      ...block,
      strokeColor: value,
    }));
  };

  const drawMeme = useCallback(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');

    if (!canvas || !context || !loadedImage) {
      return;
    }

    const { imageElement, width, height } = loadedImage;
    const { blocks } = memeState;

    canvas.width = width;
    canvas.height = height;

    context.clearRect(0, 0, width, height);
    context.drawImage(imageElement, 0, 0, width, height);

    const anyText = blocks.some((block) => block.text.trim().length > 0);
    if (!anyText) {
      return;
    }
    const marginRatio = 0.9;

    blocks.forEach((block) => {
      const trimmed = block.text.trim();
      if (!trimmed) {
        return;
      }

      const { fontSize, position, fillColor, strokeColor, dragCenter } = block;

      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.font = `${fontSize}px Impact, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`;
      context.fillStyle = fillColor;
      context.strokeStyle = strokeColor;
      context.lineJoin = 'round';
      context.miterLimit = 2;
      context.lineWidth = Math.max(2, fontSize / 8);

      const margin = fontSize * marginRatio;
      const maxWidth = width - margin * 2;

      // 根据画布宽度自动换行：
      // - 先按用户输入的换行符分段
      // - 每一段再按宽度拆成多行
      const lines: string[] = [];
      const paragraphs = trimmed.split('\n');

      paragraphs.forEach((paragraph, index) => {
        if (!paragraph) {
          // 保留空行
          if (index !== paragraphs.length - 1) {
            lines.push('');
          }
          return;
        }

        let currentLine = '';
        const chars = Array.from(paragraph); // 兼容中英文与 emoji

        chars.forEach((ch) => {
          const testLine = currentLine + ch;
          const metrics = context.measureText(testLine);
          if (metrics.width > maxWidth && currentLine !== '') {
            lines.push(currentLine);
            currentLine = ch;
          } else {
            currentLine = testLine;
          }
        });

        if (currentLine !== '') {
          lines.push(currentLine);
        }
      });

      const lineHeight = fontSize * 1.2;

      let baseX: number;
      let baseY: number;

      if (dragCenter) {
        // 用户通过拖拽指定了文字中心位置
        baseX = dragCenter.x;
        const totalHeight = (lines.length - 1) * lineHeight;
        baseY = dragCenter.y - totalHeight / 2;
      } else {
        baseX = width / 2;
        if (position === 'top') {
          baseY = margin;
        } else if (position === 'bottom') {
          baseY = height - margin - (lines.length - 1) * lineHeight;
        } else {
          const totalHeight = (lines.length - 1) * lineHeight;
          baseY = height / 2 - totalHeight / 2;
        }
      }

      lines.forEach((line, index) => {
        const y = baseY + index * lineHeight;
        context.strokeText(line, baseX, y);
        context.fillText(line, baseX, y);
      });
    });
  }, [loadedImage, memeState]);

  useEffect(() => {
    drawMeme();
  }, [drawMeme]);

  const setDragCenterForActiveBlock = (x: number, y: number) => {
    setMemeState((prev) => {
      if (prev.blocks.length === 0) {
        return prev;
      }
      const activeIndex = prev.blocks.findIndex((b) => b.id === prev.activeId);
      const resolvedIndex = activeIndex === -1 ? 0 : activeIndex;
      const blocks = prev.blocks.map((block, index) =>
        index === resolvedIndex ? { ...block, dragCenter: { x, y } } : block,
      );
      return {
        ...prev,
        blocks,
      };
    });
  };

  const updateDragPositionFromMouse = (event: MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) * canvas.width) / rect.width;
    const y = ((event.clientY - rect.top) * canvas.height) / rect.height;
    setDragCenterForActiveBlock(x, y);
  };

  const updateDragPositionFromTouch = (event: TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const touch = event.touches[0];
    if (!touch) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const x = ((touch.clientX - rect.left) * canvas.width) / rect.width;
    const y = ((touch.clientY - rect.top) * canvas.height) / rect.height;
    setDragCenterForActiveBlock(x, y);
  };

  const pickNearestBlockAndStartDrag = (canvasX: number, canvasY: number) => {
    if (!loadedImage) {
      return;
    }

    const { height } = loadedImage;

    setMemeState((prev) => {
      if (prev.blocks.length === 0) {
        return prev;
      }

      let bestId = prev.blocks[0].id;
      let bestDistSq = Number.POSITIVE_INFINITY;

      prev.blocks.forEach((block) => {
        const { fontSize, position, dragCenter } = block;
        let centerX: number;
        let centerY: number;

        if (dragCenter) {
          centerX = dragCenter.x;
          centerY = dragCenter.y;
        } else {
          const margin = fontSize * 0.9;
          centerX = loadedImage.width / 2;
          if (position === 'top') {
            centerY = margin;
          } else if (position === 'bottom') {
            centerY = height - margin;
          } else {
            centerY = height / 2;
          }
        }

        const dx = centerX - canvasX;
        const dy = centerY - canvasY;
        const distSq = dx * dx + dy * dy;
        if (distSq < bestDistSq) {
          bestDistSq = distSq;
          bestId = block.id;
        }
      });

      const blocks = prev.blocks.map((block) =>
        block.id === bestId ? { ...block, dragCenter: { x: canvasX, y: canvasY } } : block,
      );

      return {
        ...prev,
        blocks,
        activeId: bestId,
      };
    });
  };

  const handleCanvasMouseDown = (event: MouseEvent<HTMLCanvasElement>) => {
    const hasAnyText = memeState.blocks.some(
      (block) => block.text.trim().length > 0,
    );
    if (!loadedImage || !hasAnyText) {
      return;
    }
    setIsDragging(true);

    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) * canvas.width) / rect.width;
    const y = ((event.clientY - rect.top) * canvas.height) / rect.height;
    pickNearestBlockAndStartDrag(x, y);
  };

  const handleCanvasMouseMove = (event: MouseEvent<HTMLCanvasElement>) => {
    if (!isDragging) {
      return;
    }
    updateDragPositionFromMouse(event);
  };

  const handleCanvasMouseUp = () => {
    setIsDragging(false);
  };

  const handleCanvasMouseLeave = () => {
    setIsDragging(false);
  };

  const handleCanvasTouchStart = (event: TouchEvent<HTMLCanvasElement>) => {
    const hasAnyText = memeState.blocks.some(
      (block) => block.text.trim().length > 0,
    );
    if (!loadedImage || !hasAnyText) {
      return;
    }
    setIsDragging(true);

    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const touch = event.touches[0];
    if (!touch) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const x = ((touch.clientX - rect.left) * canvas.width) / rect.width;
    const y = ((touch.clientY - rect.top) * canvas.height) / rect.height;
    pickNearestBlockAndStartDrag(x, y);
  };

  const handleCanvasTouchMove = (event: TouchEvent<HTMLCanvasElement>) => {
    if (!isDragging) {
      return;
    }
    updateDragPositionFromTouch(event);
  };

  const handleCanvasTouchEnd = () => {
    setIsDragging(false);
  };

  const handleDownload = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !loadedImage) {
      return;
    }

    const hasAnyText = memeState.blocks.some(
      (block) => block.text.trim().length > 0,
    );
    if (!hasAnyText) {
      return;
    }

    const filename = `meme-${new Date()
      .toISOString()
      .replace(/[:.]/g, '-')
      .slice(0, 19)}.png`;

    if ('toBlob' in canvas) {
      canvas.toBlob((blob) => {
        if (!blob) {
          window.alert('导出图片失败，请重试。');
          return;
        }
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        URL.revokeObjectURL(url);
      }, 'image/png');
    } else {
      const dataUrl = canvas.toDataURL('image/png');
      const anchor = document.createElement('a');
      anchor.href = dataUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    }
  };

  const handleReset = () => {
    setMemeState(createDefaultMemeState());
  };

  const canDownload =
    Boolean(loadedImage) &&
    memeState.blocks.some((block) => block.text.trim().length > 0);

  const activeBlock =
    memeState.blocks.find((block) => block.id === memeState.activeId) ??
    memeState.blocks[0];

  const activeFontSize = activeBlock?.fontSize ?? 32;
  const activePosition = activeBlock?.position ?? 'center';
  const activeFillColor = activeBlock?.fillColor ?? '#ffffff';
  const activeStrokeColor = activeBlock?.strokeColor ?? '#000000';

  return (
    <div className="app-root">
      <header className="app-header">
        <h1>表情包生成器</h1>
        <p>选择一张图片，输入文字，生成属于你的专属表情包。</p>
      </header>

      <main className="app-content">
        <section className="panel" aria-label="控制面板">
          <h2>设置</h2>

          <div className="form-group">
            <label htmlFor="image-input">模板图片</label>
            <input
              id="image-input"
              className="file-input"
              type="file"
              accept="image/*"
              onChange={handleFileChange}
            />
            <p className="helper-text">
              建议使用 JPG / PNG，分辨率越高，生成的表情越清晰。
            </p>
          </div>

          <div className="form-group">
            <label>文字内容</label>
            <div className="text-block-list">
              {memeState.blocks.map((block, index) => (
                <div
                  key={block.id}
                  className={
                    block.id === memeState.activeId
                      ? 'text-block-chip text-block-chip--active'
                      : 'text-block-chip'
                  }
                  onClick={() => handleSelectBlock(block.id)}
                >
                  <span>文本 {index + 1}</span>
                  {memeState.blocks.length > 1 && (
                    <button
                      type="button"
                      className="text-block-delete"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveBlock(block.id);
                      }}
                      aria-label={`删除 文本 ${index + 1}`}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                className="text-block-add"
                onClick={handleAddBlock}
              >
                + 新增文字
              </button>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="text-input">文字内容</label>
            <textarea
              id="text-input"
              className="text-input"
              placeholder="在这里输入表情包文字，支持多行哦～"
              value={activeBlock?.text ?? ''}
              onChange={handleTextChange}
            />
            <p className="helper-text">
              多行文字请使用换行（Enter），文字会自动居中排版。
            </p>
          </div>

          <div className="form-group">
            <label htmlFor="font-size">文字大小</label>
            <div className="range-row">
              <input
                id="font-size"
                type="range"
                min={12}
                max={96}
                step={2}
                value={activeFontSize}
                onChange={handleFontSizeChange}
              />
              <span>{activeFontSize}px</span>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="position">文字位置</label>
            <select
              id="position"
              className="select-input"
              value={activePosition}
              onChange={handlePositionChange}
            >
              <option value="top">顶部</option>
              <option value="center">居中</option>
              <option value="bottom">底部</option>
            </select>
          </div>

          <div className="form-group">
            <label>颜色</label>
            <div className="color-row">
              <div className="color-field">
                <span>文字颜色</span>
                <input
                  type="color"
                  value={activeFillColor}
                  onChange={handleFillColorChange}
                />
              </div>
              <div className="color-field">
                <span>描边颜色</span>
                <input
                  type="color"
                  value={activeStrokeColor}
                  onChange={handleStrokeColorChange}
                />
              </div>
            </div>
          </div>

          <div className="button-row">
            <button
              type="button"
              className="primary-button"
              onClick={handleDownload}
              disabled={!canDownload}
            >
              下载表情包
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={handleReset}
            >
              清空文字
            </button>
          </div>
        </section>

        <section className="panel" aria-label="预览区域">
          <h2>预览</h2>
          <div className="preview-wrapper">
            <div className="preview-area">
              {loadedImage ? (
                <canvas
                  ref={canvasRef}
                  className="preview-canvas"
                  aria-label="表情包预览画布"
                  onMouseDown={handleCanvasMouseDown}
                  onMouseMove={handleCanvasMouseMove}
                  onMouseUp={handleCanvasMouseUp}
                  onMouseLeave={handleCanvasMouseLeave}
                  onTouchStart={handleCanvasTouchStart}
                  onTouchMove={handleCanvasTouchMove}
                  onTouchEnd={handleCanvasTouchEnd}
                />
              ) : (
                <div className="preview-placeholder">
                  {isImageLoading
                    ? '图片加载中...'
                    : '请先上传一张图片，再输入文字。'}
                </div>
              )}
            </div>
            <p className="helper-text">
              预览区域会实时同步你的设置，下载按钮会导出当前画布为 PNG
              图片。
            </p>
          </div>
        </section>
      </main>
    </div>
  );
};

export default App;

