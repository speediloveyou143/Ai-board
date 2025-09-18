import React, { useState, useRef, useEffect } from 'react';
import jsPDF from 'jspdf'; // For PDF generation
import { FaHandPaper, FaPen, FaSquare, FaCircle, FaFont, FaEquals, FaEraser, FaArrowRight, FaUndo, FaRedo, FaTrash, FaMoon, FaSun, FaSpinner, FaPlus, FaMinus, FaTextHeight, FaFilePdf, FaPalette, FaHighlighter } from 'react-icons/fa'; // Install: npm i react-icons

const App = () => {
  const canvasRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [isErasing, setIsErasing] = useState(false);
  const [context, setContext] = useState(null);
  const [color, setColor] = useState('#000000');
  const [highlightColor, setHighlightColor] = useState('#FFFF00'); // For highlighting
  const [brushSize, setBrushSize] = useState(5);
  const [fontSize, setFontSize] = useState(15);
  const [tool, setTool] = useState('pen');
  const [text, setText] = useState('');
  const [textPosition, setTextPosition] = useState(null);
  const [shapes, setShapes] = useState([]);
  const [history, setHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [startPos, setStartPos] = useState(null);
  const [currentShape, setCurrentShape] = useState(null);
  const [theme, setTheme] = useState('light');
  const [boardOffset, setBoardOffset] = useState({ x: 0, y: 0 });
  const [scale, setScale] = useState(1);
  const [targetScale, setTargetScale] = useState(1); // For smooth zoom
  const [panStart, setPanStart] = useState(null);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [cursorVisible, setCursorVisible] = useState(true); // For blinking cursor
  const [extraSuggestions, setExtraSuggestions] = useState('');
  const [showSuggestionsInput, setShowSuggestionsInput] = useState(false);
  const [apiKey, setApiKey] = useState(localStorage.getItem('geminiApiKey') || '');
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showBrushSizes, setShowBrushSizes] = useState(false);
  const [showFontSizes, setShowFontSizes] = useState(false);

  // Persist API key to localStorage
  useEffect(() => {
    if (apiKey) {
      localStorage.setItem('geminiApiKey', apiKey);
    }
  }, [apiKey]);

  // Blinking cursor effect
  useEffect(() => {
    if (tool !== 'text' && tool !== 'equation') return;
    const interval = setInterval(() => {
      setCursorVisible(prev => !prev);
    }, 500);
    return () => clearInterval(interval);
  }, [tool]);

  // Smooth zoom animation
  useEffect(() => {
    let animationFrame;
    const animateZoom = () => {
      if (Math.abs(scale - targetScale) < 0.01) {
        setScale(targetScale);
        return;
      }
      setScale(prev => prev + (targetScale - prev) * 0.1); // Ease towards target
      animationFrame = requestAnimationFrame(animateZoom);
    };
    animateZoom();
    return () => cancelAnimationFrame(animationFrame);
  }, [targetScale]);

  // Helper to get board coordinates
  const getBoardPos = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const offsetX = e.clientX - rect.left;
    const offsetY = e.clientY - rect.top;
    return {
      x: (offsetX - boardOffset.x) / scale,
      y: (offsetY - boardOffset.y) / scale
    };
  };

  // Initialize canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    setContext(ctx);

    const resizeCanvas = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      redrawCanvas();
    };

    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();

    return () => window.removeEventListener('resize', resizeCanvas);
  }, []);

  // Handle keypress for text input (multi-line support)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (tool !== 'text' && tool !== 'equation') return;
      if (!textPosition) return;

      if (e.key === 'Enter') {
        setText(prev => prev + '\n'); // Add new line
      } else if (e.key === 'Escape') {
        if (text.trim()) {
          addTextShape();
        } else {
          setTextPosition(null);
        }
        setText('');
        setTool('pen');
      } else if (e.key.length === 1) {
        setText(prev => prev + e.key);
      } else if (e.key === 'Backspace') {
        setText(prev => prev.slice(0, -1));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [tool, text, textPosition, color, fontSize]);

  // Add text shape to shapes array
  const addTextShape = () => {
    if (!text.trim() || !textPosition) return;
    setShapes(prev => [...prev, {
      type: 'text',
      text,
      x: textPosition.x,
      y: textPosition.y,
      color,
      size: fontSize
    }]);
    saveToHistory();
  };

  // Redraw canvas
  const redrawCanvas = () => {
    if (!context) return;

    const { width, height } = context.canvas;
    context.clearRect(0, 0, width, height);
    
    // Create a subtle grid pattern for the background
    context.fillStyle = theme === 'light' ? '#f8fafc' : '#1a1a1a';
    context.fillRect(0, 0, width, height);
    
    // Draw grid lines
    context.save();
    context.translate(boardOffset.x, boardOffset.y);
    context.scale(scale, scale);
    
    if (theme === 'light') {
      context.strokeStyle = 'rgba(0, 0, 0, 0.05)';
    } else {
      context.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    }
    context.lineWidth = 1 / scale;
    
    const gridSize = 20;
    const startX = Math.floor((-boardOffset.x / scale) / gridSize) * gridSize;
    const startY = Math.floor((-boardOffset.y / scale) / gridSize) * gridSize;
    const endX = startX + (width / scale) + gridSize * 2;
    const endY = startY + (height / scale) + gridSize * 2;
    
    for (let x = startX; x < endX; x += gridSize) {
      context.beginPath();
      context.moveTo(x, startY);
      context.lineTo(x, endY);
      context.stroke();
    }
    
    for (let y = startY; y < endY; y += gridSize) {
      context.beginPath();
      context.moveTo(startX, y);
      context.lineTo(endX, y);
      context.stroke();
    }
    
    context.restore();

    context.save();
    context.translate(boardOffset.x, boardOffset.y);
    context.scale(scale, scale);

    shapes.forEach(shape => {
      context.strokeStyle = shape.color;
      context.lineWidth = shape.size / scale;
      context.lineCap = 'round';
      context.lineJoin = 'round';

      if (shape.type === 'pen' || shape.type === 'eraser' || shape.type === 'line' || shape.type === 'arrow') {
        context.beginPath();
        if (shape.type === 'eraser') {
          context.globalCompositeOperation = 'destination-out';
        } else {
          context.globalCompositeOperation = 'source-over';
        }
        shape.points.forEach((point, i) => {
          if (i === 0) {
            context.moveTo(point.x, point.y);
          } else {
            context.lineTo(point.x, point.y);
          }
        });
        context.stroke();
        if (shape.type === 'arrow') {
          const last = shape.points[shape.points.length - 1];
          const prev = shape.points[shape.points.length - 2] || last;
          const dx = last.x - prev.x;
          const dy = last.y - prev.y;
          const angle = Math.atan2(dy, dx);
          context.beginPath();
          context.moveTo(last.x, last.y);
          context.lineTo(last.x - 15 * Math.cos(angle - Math.PI / 6), last.y - 15 * Math.sin(angle - Math.PI / 6));
          context.moveTo(last.x, last.y);
          context.lineTo(last.x - 15 * Math.cos(angle + Math.PI / 6), last.y - 15 * Math.sin(angle + Math.PI / 6));
          context.stroke();
        }
        context.globalCompositeOperation = 'source-over';
      } else if (shape.type === 'rectangle') {
        context.strokeRect(shape.x, shape.y, shape.width, shape.height);
      } else if (shape.type === 'circle') {
        context.beginPath();
        context.arc(shape.x, shape.y, shape.radius, 0, 2 * Math.PI);
        context.stroke();
      } else if (shape.type === 'text') {
        context.font = `${shape.size}px Arial`;
        context.fillStyle = shape.color;
        const lines = shape.text.split('\n');
        lines.forEach((line, i) => {
          context.fillText(line, shape.x, shape.y + (i * shape.size));
        });
      } else if (shape.type === 'highlight') {
        context.globalAlpha = 0.3;
        context.fillStyle = shape.color;
        context.fillRect(shape.x, shape.y, shape.width, shape.height);
        context.globalAlpha = 1.0;
      }
    });

    if (currentShape) {
      context.strokeStyle = color;
      context.lineWidth = brushSize / scale;
      context.lineCap = 'round';
      context.lineJoin = 'round';

      if (currentShape.type === 'pen' || currentShape.type === 'eraser' || currentShape.type === 'line' || currentShape.type === 'arrow') {
        context.beginPath();
        if (currentShape.type === 'eraser') {
          context.globalCompositeOperation = 'destination-out';
        }
        currentShape.points.forEach((point, i) => {
          if (i === 0) {
            context.moveTo(point.x, point.y);
          } else {
            context.lineTo(point.x, point.y);
          }
        });
        context.stroke();
        if (currentShape.type === 'arrow') {
          const last = currentShape.points[currentShape.points.length - 1];
          const prev = currentShape.points[currentShape.points.length - 2] || last;
          const dx = last.x - prev.x;
          const dy = last.y - prev.y;
          const angle = Math.atan2(dy, dx);
          context.beginPath();
          context.moveTo(last.x, last.y);
          context.lineTo(last.x - 15 * Math.cos(angle - Math.PI / 6), last.y - 15 * Math.sin(angle - Math.PI / 6));
          context.moveTo(last.x, last.y);
          context.lineTo(last.x - 15 * Math.cos(angle + Math.PI / 6), last.y - 15 * Math.sin(angle + Math.PI / 6));
          context.stroke();
        }
        context.globalCompositeOperation = 'source-over';
      } else if (currentShape.type === 'rectangle') {
        context.strokeRect(currentShape.x, currentShape.y, currentShape.width, currentShape.height);
      } else if (currentShape.type === 'circle') {
        context.beginPath();
        context.arc(currentShape.x, currentShape.y, currentShape.radius, 0, 2 * Math.PI);
        context.stroke();
      } else if (currentShape.type === 'highlight') {
        context.globalAlpha = 0.3;
        context.fillStyle = highlightColor;
        context.fillRect(currentShape.x, currentShape.y, currentShape.width, currentShape.height);
        context.globalAlpha = 1.0;
      }
    }

    // Draw typing text (multi-line) with blinking cursor
    if (textPosition && (tool === 'text' || tool === 'equation')) {
      context.font = `${fontSize}px Arial`;
      context.fillStyle = color;
      const lines = text.split('\n');
      let cursorX = textPosition.x;
      let cursorY = textPosition.y + (lines.length - 1) * fontSize;
      const lastLine = lines[lines.length - 1];
      const textWidth = context.measureText(lastLine).width;
      cursorX += textWidth;

      lines.forEach((line, i) => {
        context.fillText(line, textPosition.x, textPosition.y + (i * fontSize));
      });

      if (cursorVisible) {
        context.beginPath();
        context.moveTo(cursorX, cursorY - fontSize / 2);
        context.lineTo(cursorX, cursorY + fontSize / 2);
        context.strokeStyle = color;
        context.lineWidth = 2 / scale;
        context.stroke();
      }
    }

    context.restore();
  };

  useEffect(() => {
    redrawCanvas();
  }, [shapes, currentShape, theme, boardOffset, scale, text, textPosition, tool, cursorVisible]);

  // Handle wheel zoom (smooth)
  const handleWheel = (e) => {
    e.preventDefault();
    const rect = canvasRef.current.getBoundingClientRect();
    const offsetX = e.clientX - rect.left;
    const offsetY = e.clientY - rect.top;
    const mouseBoardX = (offsetX - boardOffset.x) / scale;
    const mouseBoardY = (offsetY - boardOffset.y) / scale;
    const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
    const newScale = Math.max(0.1, Math.min(5, targetScale * zoomFactor));
    setTargetScale(newScale);
    setBoardOffset({
      x: offsetX - (mouseBoardX * newScale),
      y: offsetY - (mouseBoardY * newScale)
    });
  };

  // Zoom in/out buttons
  const zoomIn = () => {
    const newScale = Math.min(5, targetScale * 1.1);
    setTargetScale(newScale);
  };

  const zoomOut = () => {
    const newScale = Math.max(0.1, targetScale / 1.1);
    setTargetScale(newScale);
  };

  // Handle mouse down
  const handleMouseDown = (e) => {
    const boardPos = getBoardPos(e);

    if (tool === 'pan') {
      setIsPanning(true);
      setPanStart({ x: e.clientX, y: e.clientY });
      return;
    }

    if ((tool === 'text' || tool === 'equation') && textPosition) {
      // If already typing, clicking elsewhere saves
      addTextShape();
      setText('');
      setTextPosition(null);
      return;
    } else if (tool === 'text' || tool === 'equation') {
      setTextPosition(boardPos);
      setText('');
      return;
    }

    setIsDrawing(true);
    setIsErasing(tool === 'eraser');

    const newShape = {
      type: tool,
      points: [boardPos],
      color: tool === 'eraser' ? '#ffffff' : (tool === 'highlight' ? highlightColor : color),
      size: brushSize
    };

    if (tool === 'rectangle' || tool === 'circle' || tool === 'highlight') {
      newShape.points = undefined;
      newShape.x = boardPos.x;
      newShape.y = boardPos.y;
      newShape.width = 0;
      newShape.height = 0;
      newShape.radius = 0;
    }

    setStartPos(boardPos);
    setCurrentShape(newShape);
  };

  // Handle mouse move
  const handleMouseMove = (e) => {
    const boardPos = getBoardPos(e);

    if (isPanning && panStart) {
      const dx = e.clientX - panStart.x;
      const dy = e.clientY - panStart.y;
      setBoardOffset(prev => ({
        x: prev.x + dx,
        y: prev.y + dy
      }));
      setPanStart({ x: e.clientX, y: e.clientY });
      return;
    }

    if (!isDrawing) return;

    if (tool === 'pen' || tool === 'eraser' || tool === 'line' || tool === 'arrow') {
      setCurrentShape(prev => ({
        ...prev,
        points: [...prev.points, boardPos]
      }));
    } else if ((tool === 'rectangle' || tool === 'highlight') && startPos) {
      setCurrentShape({
        type: tool,
        x: Math.min(startPos.x, boardPos.x),
        y: Math.min(startPos.y, boardPos.y),
        width: Math.abs(boardPos.x - startPos.x),
        height: Math.abs(boardPos.y - startPos.y),
        color: tool === 'highlight' ? highlightColor : color,
        size: brushSize
      });
    } else if (tool === 'circle' && startPos) {
      const radius = Math.sqrt(
        Math.pow(boardPos.x - startPos.x, 2) +
        Math.pow(boardPos.y - startPos.y, 2)
      );
      setCurrentShape({
        type: 'circle',
        x: startPos.x,
        y: startPos.y,
        radius,
        color,
        size: brushSize
      });
    }
  };

  // Handle mouse up
  const handleMouseUp = () => {
    if (isPanning) {
      setIsPanning(false);
      setPanStart(null);
      return;
    }

    if (!isDrawing) return;
    setIsDrawing(false);
    setIsErasing(false);

    if (currentShape) {
      if (tool === 'line' || tool === 'arrow') {
        // For line/arrow, limit to two points if needed, but since dragging, it's multi-point for smooth
      }
      setShapes(prev => [...prev, currentShape]);
      setCurrentShape(null);
      saveToHistory();
    }

    setStartPos(null);
  };

  // Save to history for undo/redo
  const saveToHistory = () => {
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push([...shapes]);
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
  };

  // Undo
  const undo = () => {
    if (historyIndex > 0) {
      setHistoryIndex(prev => prev - 1);
      setShapes(history[historyIndex - 1]);
    }
  };

  // Redo
  const redo = () => {
    if (historyIndex < history.length - 1) {
      setHistoryIndex(prev => prev + 1);
      setShapes(history[historyIndex + 1]);
    }
  };

  // Clear canvas
  const clearCanvas = () => {
    setShapes([]);
    setCurrentShape(null);
    setText('');
    setTextPosition(null);
    setHistory([]);
    setHistoryIndex(-1);
  };

  // Get board image for AI summarization
  const getBoardImage = () => {
    if (!shapes.length && !currentShape && !textPosition) return null;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

    // Include shapes
    shapes.forEach(shape => {
      if (shape.type === 'text') {
        const approxWidth = shape.text.length * shape.size * 0.6;
        minX = Math.min(minX, shape.x);
        minY = Math.min(minY, shape.y - shape.size);
        maxX = Math.max(maxX, shape.x + approxWidth);
        maxY = Math.max(maxY, shape.y);
      } else if (shape.type === 'rectangle' || shape.type === 'highlight') {
        minX = Math.min(minX, shape.x);
        minY = Math.min(minY, shape.y);
        maxX = Math.max(maxX, shape.x + shape.width);
        maxY = Math.max(maxY, shape.y + shape.height);
      } else if (shape.type === 'circle') {
        minX = Math.min(minX, shape.x - shape.radius);
        minY = Math.min(minY, shape.y - shape.radius);
        maxX = Math.max(maxX, shape.x + shape.radius);
        maxY = Math.max(maxY, shape.y + shape.radius);
      } else if (shape.points) {
        shape.points.forEach(p => {
          minX = Math.min(minX, p.x);
          minY = Math.min(minY, p.y);
          maxX = Math.max(maxX, p.x);
          maxY = Math.max(maxY, p.y);
        });
      }
    });

    // Include current shape
    if (currentShape) {
      if (currentShape.type === 'rectangle' || currentShape.type === 'highlight') {
        minX = Math.min(minX, currentShape.x);
        minY = Math.min(minY, currentShape.y);
        maxX = Math.max(maxX, currentShape.x + currentShape.width);
        maxY = Math.max(maxY, currentShape.y + currentShape.height);
      } else if (currentShape.type === 'circle') {
        minX = Math.min(minX, currentShape.x - currentShape.radius);
        minY = Math.min(minY, currentShape.y - currentShape.radius);
        maxX = Math.max(maxX, currentShape.x + currentShape.radius);
        maxY = Math.max(maxY, currentShape.y + currentShape.radius);
      } else if (currentShape.points) {
        currentShape.points.forEach(p => {
          minX = Math.min(minX, p.x);
          minY = Math.min(minY, p.y);
          maxX = Math.max(maxX, p.x);
          maxY = Math.max(maxY, p.y);
        });
      }
    }

    // Include current text
    if (textPosition && text) {
      const approxWidth = text.length * fontSize * 0.6;
      minX = Math.min(minX, textPosition.x);
      minY = Math.min(minY, textPosition.y - fontSize);
      maxX = Math.max(maxX, textPosition.x + approxWidth);
      maxY = Math.max(maxY, textPosition.y);
    }

    if (minX === Infinity) return null;

    const padding = 50;
    const width = Math.max(100, maxX - minX + padding * 2);
    const height = Math.max(100, maxY - minY + padding * 2);

    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const ctx = offscreen.getContext('2d');

    ctx.fillStyle = theme === 'light' ? '#ffffff' : '#1a1a1a';
    ctx.fillRect(0, 0, width, height);

    ctx.translate(padding - minX, padding - minY);

    // Draw shapes
    shapes.forEach(shape => {
      ctx.strokeStyle = shape.color;
      ctx.lineWidth = shape.size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (shape.type === 'pen' || shape.type === 'eraser' || shape.type === 'line' || shape.type === 'arrow') {
        ctx.beginPath();
        if (shape.type === 'eraser') {
          ctx.globalCompositeOperation = 'destination-out';
        } else {
          ctx.globalCompositeOperation = 'source-over';
        }
        shape.points.forEach((point, i) => {
          if (i === 0) {
            ctx.moveTo(point.x, point.y);
          } else {
            ctx.lineTo(point.x, point.y);
          }
        });
        ctx.stroke();
        if (shape.type === 'arrow') {
          const last = shape.points[shape.points.length - 1];
          const prev = shape.points[shape.points.length - 2] || last;
          const dx = last.x - prev.x;
          const dy = last.y - prev.y;
          const angle = Math.atan2(dy, dx);
          ctx.beginPath();
          ctx.moveTo(last.x, last.y);
          ctx.lineTo(last.x - 15 * Math.cos(angle - Math.PI / 6), last.y - 15 * Math.sin(angle - Math.PI / 6));
          ctx.moveTo(last.x, last.y);
          ctx.lineTo(last.x - 15 * Math.cos(angle + Math.PI / 6), last.y - 15 * Math.sin(angle + Math.PI / 6));
          ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over';
      } else if (shape.type === 'rectangle') {
        ctx.strokeRect(shape.x, shape.y, shape.width, shape.height);
      } else if (shape.type === 'circle') {
        ctx.beginPath();
        ctx.arc(shape.x, shape.y, shape.radius, 0, 2 * Math.PI);
        ctx.stroke();
      } else if (shape.type === 'text') {
        ctx.font = `${shape.size}px Arial`;
        ctx.fillStyle = shape.color;
        const lines = shape.text.split('\n');
        lines.forEach((line, i) => {
          ctx.fillText(line, shape.x, shape.y + (i * shape.size));
        });
      } else if (shape.type === 'highlight') {
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = shape.color;
        ctx.fillRect(shape.x, shape.y, shape.width, shape.height);
        ctx.globalAlpha = 1.0;
      }
    });

    // Draw current shape
    if (currentShape) {
      ctx.strokeStyle = currentShape.color || (currentShape.type === 'highlight' ? highlightColor : color);
      ctx.lineWidth = currentShape.size || brushSize;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (currentShape.type === 'pen' || currentShape.type === 'eraser' || currentShape.type === 'line' || currentShape.type === 'arrow') {
        ctx.beginPath();
        if (currentShape.type === 'eraser') {
          ctx.globalCompositeOperation = 'destination-out';
        }
        currentShape.points.forEach((point, i) => {
          if (i === 0) {
            ctx.moveTo(point.x, point.y);
          } else {
            ctx.lineTo(point.x, point.y);
          }
        });
        ctx.stroke();
        if (currentShape.type === 'arrow') {
          const last = currentShape.points[currentShape.points.length - 1];
          const prev = currentShape.points[currentShape.points.length - 2] || last;
          const dx = last.x - prev.x;
          const dy = last.y - prev.y;
          const angle = Math.atan2(dy, dx);
          ctx.beginPath();
          ctx.moveTo(last.x, last.y);
          ctx.lineTo(last.x - 15 * Math.cos(angle - Math.PI / 6), last.y - 15 * Math.sin(angle - Math.PI / 6));
          ctx.moveTo(last.x, last.y);
          ctx.lineTo(last.x - 15 * Math.cos(angle + Math.PI / 6), last.y - 15 * Math.sin(angle + Math.PI / 6));
          ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over';
      } else if (currentShape.type === 'rectangle') {
        ctx.strokeRect(currentShape.x, currentShape.y, currentShape.width, currentShape.height);
      } else if (currentShape.type === 'circle') {
        ctx.beginPath();
        ctx.arc(currentShape.x, currentShape.y, currentShape.radius, 0, 2 * Math.PI);
        ctx.stroke();
      } else if (currentShape.type === 'highlight') {
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = highlightColor;
        ctx.fillRect(currentShape.x, currentShape.y, currentShape.width, currentShape.height);
        ctx.globalAlpha = 1.0;
      }
    }

    // Draw current text
    if (textPosition && text) {
      ctx.font = `${fontSize}px Arial`;
      ctx.fillStyle = color;
      const lines = text.split('\n');
      lines.forEach((line, i) => {
        ctx.fillText(line, textPosition.x, textPosition.y + (i * fontSize));
      });
    }

    return offscreen.toDataURL('image/png').split(',')[1];
  };

  // Handle summarize button click - show input box
  const handleSummarizeClick = () => {
    if (!apiKey.trim()) {
      alert('Please enter your Gemini API key first.');
      return;
    }
    setShowSuggestionsInput(true);
  };

  // Handle summarization with Gemini API using image
  const summarizeContent = async () => {
    setShowSuggestionsInput(false);
    setIsSummarizing(true);

    const imageData = getBoardImage();

    if (!imageData) {
      alert('The board is empty. Please add some content to summarize.');
      setIsSummarizing(false);
      return;
    }

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash-latest:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            contents: [{
              parts: [{
                text: `Analyze this infinite board which may contain drawings, shapes, and text. Create concise, straight-to-the-point notes with proper headings, subheadings, and bullet points. Act as an intelligent teacher providing clear explanations and key takeaways. ${extraSuggestions ? `Additional suggestions: ${extraSuggestions}` : ''}`
              }, {
                inline_data: {
                  mime_type: 'image/png',
                  data: imageData
                }
              }]
            }]
          })
        }
      );

      if (!response.ok) {
        throw new Error(`API error: ${response.status}`);
      }

      const data = await response.json();
      const summary = data.candidates[0].content.parts[0].text;

      createPDF(summary);
    } catch (error) {
      console.error('Error calling Gemini API:', error);
      alert('Failed to generate summary. Please check your API key and try again.');
    } finally {
      setIsSummarizing(false);
      setExtraSuggestions('');
    }
  };

  // Create PDF from markdown with side headings and highlighting
  const createPDF = (markdown) => {
    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });
      const pageWidth = doc.internal.pageSize.width; // 210mm for A4
      const pageHeight = doc.internal.pageSize.height; // 297mm for A4
      const sidebarWidth = 40; // Sidebar width
      const contentWidth = pageWidth - sidebarWidth - 15; // Content area
      const marginLeft = sidebarWidth + 10; // Left margin for content
      const marginTop = 30; // Top margin
      let y = marginTop;

      // Add title page
      doc.setFillColor(25, 118, 210); // Blue background
      doc.rect(0, 0, pageWidth, pageHeight, 'F');
      doc.setFontSize(24);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(255, 255, 255);
      doc.text('Board Notes Summary', pageWidth / 2, pageHeight / 3, { align: 'center' });
      doc.setFontSize(12);
      doc.setFont('helvetica', 'normal');
      const now = new Date();
      const dateStr = now.toLocaleDateString() + ' ' + now.toLocaleTimeString();
      doc.text(`Generated: ${dateStr}`, pageWidth / 2, pageHeight / 3 + 10, { align: 'center' });
      doc.addPage();

      // Function to draw header and sidebar on each page
      const drawPageLayout = () => {
        // Header
        doc.setFillColor(25, 118, 210); // Blue header
        doc.rect(0, 0, pageWidth, 20, 'F');
        doc.setFontSize(16);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(255, 255, 255);
        doc.text('Board Notes', 10, 14);

        // Sidebar background
        doc.setFillColor(240, 244, 248); // Light grey sidebar
        doc.rect(0, 20, sidebarWidth, pageHeight - 20, 'F');
        doc.setDrawColor(200, 200, 200);
        doc.line(sidebarWidth, 20, sidebarWidth, pageHeight);

        // Content border
        doc.setDrawColor(200, 200, 200);
        doc.setLineWidth(0.2);
        doc.rect(marginLeft - 5, marginTop - 10, contentWidth + 10, pageHeight - marginTop - 15);
      };
      drawPageLayout();

      // Process markdown
      const lines = markdown.split('\n').filter(line => line.trim()); // Remove empty lines
      let currentSection = '';

      lines.forEach((line, index) => {
        // Check for page overflow
        if (y > pageHeight - 20) {
          doc.addPage();
          y = marginTop;
          drawPageLayout();
        }

        if (line.startsWith('# ')) {
          // Main heading
          currentSection = line.slice(2).trim();
          const sidebarHeight = Math.max(20, doc.getTextWidth(currentSection) * 0.3); // Dynamic height

          // Sidebar heading
          doc.setFillColor(25, 118, 210); // Blue
          doc.rect(5, y - 10, sidebarWidth - 10, sidebarHeight, 'F');
          doc.setFontSize(12);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(255, 255, 255);
          // Truncate if too long
          let truncatedSection = currentSection;
          if (doc.getTextWidth(currentSection) > sidebarWidth - 10) {
            while (doc.getTextWidth(truncatedSection + '...') > sidebarWidth - 10 && truncatedSection.length > 0) {
              truncatedSection = truncatedSection.slice(0, -1);
            }
            truncatedSection += '...';
          }
          doc.text(truncatedSection, 8, y);

          // Main heading in content area
          doc.setFontSize(16);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(25, 118, 210);
          const wrapped = doc.splitTextToSize(currentSection, contentWidth);
          wrapped.forEach(wrapLine => {
            if (y > pageHeight - 20) {
              doc.addPage();
              y = marginTop;
              drawPageLayout();
            }
            doc.text(wrapLine, marginLeft, y);
            y += 8;
          });
          y += 4;
        } else if (line.startsWith('## ')) {
          // Subheading
          doc.setFontSize(14);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(211, 47, 47); // Red
          const text = line.slice(3).trim();
          const wrapped = doc.splitTextToSize(text, contentWidth);
          wrapped.forEach(wrapLine => {
            if (y > pageHeight - 20) {
              doc.addPage();
              y = marginTop;
              drawPageLayout();
            }
            doc.text(wrapLine, marginLeft, y);
            y += 7;
          });
          y += 3;
        } else if (line.startsWith('### ')) {
          // Tertiary heading
          doc.setFontSize(12);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(100, 100, 100);
          const text = line.slice(4).trim();
          const wrapped = doc.splitTextToSize(text, contentWidth);
          wrapped.forEach(wrapLine => {
            if (y > pageHeight - 20) {
              doc.addPage();
              y = marginTop;
              drawPageLayout();
            }
            doc.text(wrapLine, marginLeft, y);
            y += 6;
          });
          y += 2;
        } else if (line.startsWith('- ')) {
          // Bullet points with inline bold
          const bulletText = line.slice(2).trim();
          const parts = bulletText.split(/(\*\*.*?\*\*)/); // Split on bold markers
          let x = marginLeft;
          doc.setFontSize(11);
          doc.setTextColor(80, 80, 80);
          // Bullet symbol
          doc.setFillColor(25, 118, 210);
          doc.circle(marginLeft - 3, y - 1, 1, 'F');
          x += 5;

          parts.forEach(part => {
            const isBold = part.startsWith('**') && part.endsWith('**');
            const cleanText = isBold ? part.slice(2, -2) : part;
            const textWidth = doc.getTextWidth(cleanText);
            if (isBold) {
              // Highlighted background
              doc.setFillColor(255, 255, 153); // Bright yellow
              doc.setDrawColor(200, 200, 200);
              doc.setLineWidth(0.2);
              doc.rect(x - 2, y - 5, textWidth + 4, 8, 'FD');
              doc.setFont('helvetica', 'bold');
            } else {
              doc.setFont('helvetica', 'normal');
            }
            if (y > pageHeight - 20) {
              doc.addPage();
              y = marginTop;
              drawPageLayout();
              x = marginLeft + 5;
              doc.setFillColor(25, 118, 210);
              doc.circle(marginLeft - 3, y - 1, 1, 'F');
            }
            doc.text(cleanText, x, y);
            x += textWidth;
          });
          y += 8;
        } else if (line.trim()) {
          // Regular text with inline bold
          const parts = line.split(/(\*\*.*?\*\*)/);
          let x = marginLeft;
          doc.setFontSize(11);
          doc.setFont('helvetica', 'normal');
          doc.setTextColor(80, 80, 80);

          parts.forEach(part => {
            const isBold = part.startsWith('**') && part.endsWith('**');
            const cleanText = isBold ? part.slice(2, -2) : part;
            const textWidth = doc.getTextWidth(cleanText);
            if (isBold) {
              doc.setFillColor(255, 255, 153);
              doc.setDrawColor(200, 200, 200);
              doc.setLineWidth(0.2);
              doc.rect(x - 2, y - 5, textWidth + 4, 8, 'FD');
              doc.setFont('helvetica', 'bold');
            } else {
              doc.setFont('helvetica', 'normal');
            }
            const wrapped = doc.splitTextToSize(cleanText, contentWidth - (x - marginLeft));
            wrapped.forEach((wrapLine, i) => {
              if (y > pageHeight - 20) {
                doc.addPage();
                y = marginTop;
                drawPageLayout();
                x = marginLeft;
              }
              doc.text(wrapLine, x, y + (i * 6));
              if (i > 0) x = marginLeft; // Reset x for wrapped lines
            });
            x += textWidth;
          });
          y += 6 * (parts.some(part => doc.splitTextToSize(part.startsWith('**') ? part.slice(2, -2) : part, contentWidth).length > 1) ? doc.splitTextToSize(line.replace(/\*\*(.*?)\*\*/g, '$1'), contentWidth).length : 1) + 2;
        }
      });

      // Add footer with page numbers
      const pageCount = doc.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFillColor(240, 240, 240); // Light grey footer
        doc.rect(0, pageHeight - 15, pageWidth, 15, 'F');
        doc.setFontSize(9);
        doc.setFont('helvetica', 'italic');
        doc.setTextColor(80, 80, 80);
        doc.text(`Page ${i} of ${pageCount}`, pageWidth - 20, pageHeight - 5, { align: 'right' });
        // Add creation date on first page
        if (i === 1) {
          doc.text(`Created: ${dateStr}`, marginLeft, pageHeight - 5);
        }
      }

      // Save the PDF
      doc.save('board-notes.pdf');
    } catch (error) {
      console.error('Error creating PDF:', error);
      alert('Failed to create PDF. Please check the console for details or try again.');
    }
  };

  const fontSizes = Array.from({ length: 40 }, (_, i) => i + 1);
  const brushSizes = [1, 3, 5, 8, 10, 15, 20];
  const highlightColors = ['#FFFF00', '#FFCCCB', '#90EE90', '#ADD8E6', '#D8BFD8'];

  return (
    <div className={`h-screen w-screen overflow-hidden ${theme === 'light' ? 'bg-gradient-to-br from-blue-50 to-indigo-100' : 'bg-gradient-to-br from-gray-900 to-gray-800'}`}>
      {/* Fancy Toolbar - Fixed at top center with proper spacing */}
      <div className={`fixed top-4 left-1/2 transform -translate-x-1/2 z-10 flex items-center justify-center space-x-2 p-3 rounded-2xl ${theme === 'light' ? 'bg-white/90' : 'bg-gray-800/90'} shadow-2xl backdrop-blur-lg border ${theme === 'light' ? 'border-gray-200' : 'border-gray-700'}`}>
        <button title="Pan" className={`p-3 rounded-xl transition-all duration-300 ${tool === 'pan' ? 'bg-indigo-500 text-white scale-110 shadow-md' : theme === 'light' ? 'hover:bg-gray-100 hover:scale-105' : 'hover:bg-gray-700 hover:scale-105'}`} onClick={() => setTool('pan')}>
          <FaHandPaper size={18} />
        </button>
        <button title="Pen" className={`p-3 rounded-xl transition-all duration-300 ${tool === 'pen' ? 'bg-indigo-500 text-white scale-110 shadow-md' : theme === 'light' ? 'hover:bg-gray-100 hover:scale-105' : 'hover:bg-gray-700 hover:scale-105'}`} onClick={() => setTool('pen')}>
          <FaPen size={18} />
        </button>
        <button title="Eraser" className={`p-3 rounded-xl transition-all duration-300 ${tool === 'eraser' ? 'bg-indigo-500 text-white scale-110 shadow-md' : theme === 'light' ? 'hover:bg-gray-100 hover:scale-105' : 'hover:bg-gray-700 hover:scale-105'}`} onClick={() => setTool('eraser')}>
          <FaEraser size={18} />
        </button>
        <button title="Line" className={`p-3 rounded-xl transition-all duration-300 ${tool === 'line' ? 'bg-indigo-500 text-white scale-110 shadow-md' : theme === 'light' ? 'hover:bg-gray-100 hover:scale-105' : 'hover:bg-gray-700 hover:scale-105'}`} onClick={() => setTool('line')}>
          <FaArrowRight className="rotate-45" size={18} />
        </button>
        <button title="Arrow" className={`p-3 rounded-xl transition-all duration-300 ${tool === 'arrow' ? 'bg-indigo-500 text-white scale-110 shadow-md' : theme === 'light' ? 'hover:bg-gray-100 hover:scale-105' : 'hover:bg-gray-700 hover:scale-105'}`} onClick={() => setTool('arrow')}>
          <FaArrowRight size={18} />
        </button>
        <button title="Rectangle" className={`p-3 rounded-xl transition-all duration-300 ${tool === 'rectangle' ? 'bg-indigo-500 text-white scale-110 shadow-md' : theme === 'light' ? 'hover:bg-gray-100 hover:scale-105' : 'hover:bg-gray-700 hover:scale-105'}`} onClick={() => setTool('rectangle')}>
          <FaSquare size={18} />
        </button>
        <button title="Circle" className={`p-3 rounded-xl transition-all duration-300 ${tool === 'circle' ? 'bg-indigo-500 text-white scale-110 shadow-md' : theme === 'light' ? 'hover:bg-gray-100 hover:scale-105' : 'hover:bg-gray-700 hover:scale-105'}`} onClick={() => setTool('circle')}>
          <FaCircle size={18} />
        </button>
        <button title="Text" className={`p-3 rounded-xl transition-all duration-300 ${tool === 'text' ? 'bg-indigo-500 text-white scale-110 shadow-md' : theme === 'light' ? 'hover:bg-gray-100 hover:scale-105' : 'hover:bg-gray-700 hover:scale-105'}`} onClick={() => setTool('text')}>
          <FaFont size={18} />
        </button>
        <button title="Equation" className={`p-3 rounded-xl transition-all duration-300 ${tool === 'equation' ? 'bg-indigo-500 text-white scale-110 shadow-md' : theme === 'light' ? 'hover:bg-gray-100 hover:scale-105' : 'hover:bg-gray-700 hover:scale-105'}`} onClick={() => setTool('equation')}>
          <FaEquals size={18} />
        </button>
        <button title="Highlight" className={`p-3 rounded-xl transition-all duration-300 ${tool === 'highlight' ? 'bg-indigo-500 text-white scale-110 shadow-md' : theme === 'light' ? 'hover:bg-gray-100 hover:scale-105' : 'hover:bg-gray-700 hover:scale-105'}`} onClick={() => setTool('highlight')}>
          <FaHighlighter size={18} />
        </button>
        
        <div className="relative">
          <button 
            title="Color" 
            className={`p-3 rounded-xl transition-all duration-300 ${theme === 'light' ? 'hover:bg-gray-100 hover:scale-105' : 'hover:bg-gray-700 hover:scale-105'}`} 
            onClick={() => setShowColorPicker(!showColorPicker)}
          >
            <FaPalette size={18} />
          </button>
          {showColorPicker && (
            <div className={`absolute top-12 left-0 p-2 rounded-lg shadow-xl z-20 ${theme === 'light' ? 'bg-white' : 'bg-gray-800'}`}>
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="w-10 h-10 cursor-pointer rounded-lg transition-all duration-300 hover:scale-105 mb-2" title="Color" />
              <div className="grid grid-cols-2 gap-2">
                {['#000000', '#FF0000', '#00FF00', '#0000FF', '#FFFF00', '#FF00FF', '#00FFFF', '#FFFFFF'].map((c) => (
                  <div
                    key={c}
                    className="w-6 h-6 rounded cursor-pointer border border-gray-300"
                    style={{ backgroundColor: c }}
                    onClick={() => setColor(c)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
        
        <div className="relative">
          <button 
            title="Brush Size" 
            className={`p-3 rounded-xl transition-all duration-300 ${theme === 'light' ? 'hover:bg-gray-100 hover:scale-105' : 'hover:bg-gray-700 hover:scale-105'}`} 
            onClick={() => setShowBrushSizes(!showBrushSizes)}
          >
            <FaTextHeight size={18} />
          </button>
          {showBrushSizes && (
            <div className={`absolute top-12 left-0 p-2 rounded-lg shadow-xl z-20 ${theme === 'light' ? 'bg-white' : 'bg-gray-800'}`}>
              {brushSizes.map((size) => (
                <div
                  key={size}
                  className={`p-2 cursor-pointer rounded-md ${brushSize === size ? (theme === 'light' ? 'bg-blue-100' : 'bg-blue-800') : ''} ${theme === 'light' ? 'hover:bg-gray-100' : 'hover:bg-gray-700'}`}
                  onClick={() => setBrushSize(size)}
                >
                  <div className="flex items-center">
                    <div 
                      className="rounded-full bg-black"
                      style={{ width: size, height: size }}
                    ></div>
                    <span className="ml-2 text-xs">{size}px</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        
        <div className="relative">
          <button 
            title="Font Size" 
            className={`p-3 rounded-xl transition-all duration-300 ${theme === 'light' ? 'hover:bg-gray-100 hover:scale-105' : 'hover:bg-gray-700 hover:scale-105'}`} 
            onClick={() => setShowFontSizes(!showFontSizes)}
          >
            <span className="text-sm font-bold">{fontSize}</span>
          </button>
          {showFontSizes && (
            <div className={`absolute top-12 left-0 p-2 rounded-lg shadow-xl z-20 max-h-40 overflow-y-auto ${theme === 'light' ? 'bg-white' : 'bg-gray-800'}`}>
              {fontSizes.filter((_, i) => i % 2 === 0).map((size) => (
                <div
                  key={size}
                  className={`p-1 cursor-pointer rounded-md ${fontSize === size ? (theme === 'light' ? 'bg-blue-100' : 'bg-blue-800') : ''} ${theme === 'light' ? 'hover:bg-gray-100' : 'hover:bg-gray-700'}`}
                  onClick={() => setFontSize(size)}
                >
                  <span className="text-xs">{size}px</span>
                </div>
              ))}
            </div>
          )}
        </div>
        
        <button title="Undo" className={`p-3 rounded-xl transition-all duration-300 ${theme === 'light' ? 'hover:bg-gray-100 hover:scale-105' : 'hover:bg-gray-700 hover:scale-105'}`} onClick={undo}>
          <FaUndo size={18} />
        </button>
        <button title="Redo" className={`p-3 rounded-xl transition-all duration-300 ${theme === 'light' ? 'hover:bg-gray-100 hover:scale-105' : 'hover:bg-gray-700 hover:scale-105'}`} onClick={redo}>
          <FaRedo size={18} />
        </button>
        <button title="Clear" className={`p-3 rounded-xl transition-all duration-300 ${theme === 'light' ? 'hover:bg-gray-100 hover:scale-105' : 'hover:bg-gray-700 hover:scale-105'}`} onClick={clearCanvas}>
          <FaTrash size={18} />
        </button>
        <button title="Summarize" className={`p-3 rounded-xl bg-gradient-to-r from-green-500 to-teal-500 text-white hover:from-green-600 hover:to-teal-600 flex items-center transition-all duration-300 hover:scale-105 shadow-md`} onClick={handleSummarizeClick} disabled={isSummarizing}>
          {isSummarizing ? <FaSpinner className="animate-spin" size={18} /> : <FaFilePdf size={18} />}
        </button>
        <button title="Zoom In" className={`p-3 rounded-xl transition-all duration-300 ${theme === 'light' ? 'hover:bg-gray-100 hover:scale-105' : 'hover:bg-gray-700 hover:scale-105'}`} onClick={zoomIn}>
          <FaPlus size={18} />
        </button>
        <button title="Zoom Out" className={`p-3 rounded-xl transition-all duration-300 ${theme === 'light' ? 'hover:bg-gray-100 hover:scale-105' : 'hover:bg-gray-700 hover:scale-105'}`} onClick={zoomOut}>
          <FaMinus size={18} />
        </button>
        <button title="Toggle Theme" className={`p-3 rounded-xl transition-all duration-300 ${theme === 'light' ? 'hover:bg-gray-100 hover:scale-105' : 'hover:bg-gray-700 hover:scale-105'}`} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
          {theme === 'light' ? <FaMoon size={18} /> : <FaSun size={18} />}
        </button>
        
        {/* Highlight Colors */}
        <div className="flex space-x-1">
          {highlightColors.map((hColor) => (
            <div
              key={hColor}
              className={`w-6 h-6 rounded-lg cursor-pointer border-2 ${highlightColor === hColor ? 'border-white ring-2 ring-indigo-400' : 'border-gray-300'}`}
              style={{ backgroundColor: hColor }}
              onClick={() => setHighlightColor(hColor)}
              title="Highlight Color"
            />
          ))}
        </div>
        
        {/* API Key Input Field */}
        <input
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder="Gemini API Key"
          className={`p-2 rounded-xl text-sm w-32 transition-all duration-300 ${theme === 'light' ? 'bg-white border border-gray-300' : 'bg-gray-700 text-white border-gray-600'} hover:scale-105`}
          title="Enter your Gemini API Key"
        />
      </div>

      {/* Canvas */}
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
        className="absolute top-0 left-0 cursor-crosshair w-full h-full"
      />

      {/* Zoom Level Indicator */}
      <div className={`fixed bottom-4 right-4 z-10 px-3 py-2 rounded-full ${theme === 'light' ? 'bg-white/80 text-gray-800' : 'bg-gray-800/80 text-white'} shadow-md`}>
        {Math.round(scale * 100)}%
      </div>

      {/* Suggestions Input Modal */}
      {showSuggestionsInput && (
        <div className="absolute z-20 top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-white p-6 rounded-2xl shadow-2xl w-96 border border-gray-200">
          <h3 className="text-lg font-bold mb-3 text-gray-800">Extra Suggestions for AI</h3>
          <input
            type="text"
            value={extraSuggestions}
            onChange={(e) => setExtraSuggestions(e.target.value)}
            className="border border-gray-300 p-3 w-full mb-4 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="Enter extra suggestions (optional)"
            autoFocus
          />
          <div className="flex justify-end space-x-3">
            <button 
              className="px-4 py-2 rounded-xl bg-gray-200 text-gray-800 hover:bg-gray-300 transition-colors"
              onClick={() => {
                setShowSuggestionsInput(false);
                setExtraSuggestions('');
              }}
            >
              Cancel
            </button>
            <button 
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-500 to-indigo-600 text-white hover:from-blue-600 hover:to-indigo-700 transition-colors"
              onClick={summarizeContent}
            >
              Summarize
            </button>
          </div>
        </div>
      )}

      {/* AI Processing Overlay */}
      {isSummarizing && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70 z-20">
          <div className="text-white text-2xl flex flex-col items-center space-y-4 bg-gray-900 p-8 rounded-2xl shadow-2xl">
            <FaSpinner className="animate-spin text-4xl" />
            <span>AI Processing Your Notes...</span>
            <p className="text-sm text-gray-400 mt-2">This may take a few moments</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;

