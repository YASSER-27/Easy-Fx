// @ts-nocheck
import { useState, useEffect, useRef, useCallback } from 'react'
import { FolderPlus, Copy, Download, Trash2, Search, Menu, X, Play, Pause } from 'lucide-react'

type MediaFile = {
  id: string
  name: string
  category: string
  path: string
  type: 'video' | 'audio' | 'image'
  addedAt: number
  isBundled?: boolean
}

// Single shared AudioContext to avoid "too many AudioContexts" error
let sharedAudioCtx: AudioContext | null = null
function getSharedAudioContext(): AudioContext {
  if (!sharedAudioCtx) {
    sharedAudioCtx = new (window.AudioContext || (window as any).webkitAudioContext)()
  }
  return sharedAudioCtx
}

// Matrix Title Animation Component
function MatrixTitle() {
  const [text, setText] = useState('EASY FX')
  const targets = ['EASY FX', 'BY YASSER27']
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#$%&*!'
  
  useEffect(() => {
    let currentTargetIdx = 0
    let interval: NodeJS.Timeout
    let timeout: NodeJS.Timeout

    const scramble = () => {
      currentTargetIdx = (currentTargetIdx + 1) % targets.length
      const target = targets[currentTargetIdx]
      let iterations = 0
      
      interval = setInterval(() => {
        setText(prev => 
          target.split('').map((char, index) => {
            if (index < iterations) return target[index]
            return chars[Math.floor(Math.random() * chars.length)]
          }).join('')
        )
        if (iterations >= target.length) clearInterval(interval)
        iterations += 1/3
      }, 50)
      
      timeout = setTimeout(scramble, 4000)
    }
    
    timeout = setTimeout(scramble, 3000)
    return () => { clearInterval(interval); clearTimeout(timeout) }
  }, [])

  return (
    <h1 className="text-lg font-bold bg-gradient-to-r from-pink-500 to-violet-500 text-transparent bg-clip-text whitespace-nowrap font-mono tracking-wider min-w-[120px]">
      {text}
    </h1>
  )
}

function App() {
  const [files, setFiles] = useState<MediaFile[]>([])
  const [activeCategory, setActiveCategory] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [volume, setVolume] = useState(50)
  const [gridSize, setGridSize] = useState(4)
  const [isLoading, setIsLoading] = useState(true)
  const [contextMenu, setContextMenu] = useState<{ x: number, y: number, file: MediaFile } | null>(null)
  const [notification, setNotification] = useState<{ message: string, visible: boolean }>({ message: '', visible: false })
  const [isSidebarMinimized, setIsSidebarMinimized] = useState(false)
  const [selectedFile, setSelectedFile] = useState<MediaFile | null>(null)
  
  // Dock & Lazy Loading States
  const [dockFilter, setDockFilter] = useState<'all' | 'audio' | 'video' | 'image'>('all')
  const [visibleCount, setVisibleCount] = useState(25)

  const CATEGORIES = ['All', ...Array.from(new Set(files.map(f => f.category)))]

  useEffect(() => { loadFiles() }, [])

  // Reset lazy load when filters change
  useEffect(() => {
    setVisibleCount(25)
  }, [activeCategory, searchQuery, dockFilter])

  const loadFiles = async () => {
    setIsLoading(true)
    const data = await window.api.getFiles()
    setFiles(data)
    setIsLoading(false)
  }

  const handleImport = async () => {
    const category = activeCategory === 'All' ? 'Sound FX' : activeCategory
    const result = await window.api.importFile(category)
    if (result.success) { loadFiles(); showNotification('Import Done') }
  }

  const handleDelete = async (id: string) => {
    await window.api.deleteFile(id)
    loadFiles()
    setContextMenu(null)
    if (selectedFile?.id === id) setSelectedFile(null)
  }

  const handleExport = async (id: string) => {
    setContextMenu(null)
    const result = await window.api.exportFile(id)
    if (result.success) showNotification('Exported Successfully')
  }

  const handleCopy = async (id: string) => {
    setContextMenu(null)
    const result = await window.api.copyToClipboard(id)
    if (result.success) showNotification('Copied!')
  }

  const showNotification = (msg: string) => {
    setNotification({ message: msg, visible: true })
    setTimeout(() => setNotification({ message: '', visible: false }), 3000)
  }

  const filteredFiles = files.filter(f => {
    const matchesCategory = activeCategory === 'All' || f.category.toLowerCase() === activeCategory.toLowerCase()
    const matchesSearch = f.name.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesDock = activeCategory === 'All' ? (dockFilter === 'all' || f.type === dockFilter) : true
    return matchesCategory && matchesSearch && matchesDock
  })

  const currentFiles = filteredFiles.slice(0, visibleCount)

  // Infinite Scroll Handler
  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget
    if (scrollHeight - scrollTop <= clientHeight * 1.5) {
      if (visibleCount < filteredFiles.length) {
        setVisibleCount(prev => Math.min(prev + 25, filteredFiles.length))
      }
    }
  }

  useEffect(() => {
    const handleClick = () => setContextMenu(null)
    window.addEventListener('click', handleClick)
    return () => window.removeEventListener('click', handleClick)
  }, [])

  return (
    <div className="flex h-screen bg-[#151515] text-white select-none overflow-hidden relative">
      
      {/* ─── Sidebar ─── */}
      <div className={`${isSidebarMinimized ? 'w-16' : 'w-52'} transition-all duration-300 bg-[#111] border-r border-[#222] flex flex-col shrink-0 z-20`}>
        
        {/* Header */}
        <div className="flex items-center justify-between px-3 py-3 border-b border-[#222]">
          {!isSidebarMinimized && (
            <MatrixTitle />
          )}
          <button onClick={() => setIsSidebarMinimized(!isSidebarMinimized)} className="p-1.5 rounded-md hover:bg-[#222] text-gray-400 hover:text-white transition-colors cursor-pointer">
            <Menu size={16} />
          </button>
        </div>

        {/* Search */}
        {!isSidebarMinimized && (
          <div className="px-3 py-2 relative">
            <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-500" size={13} />
            <input 
              type="text" placeholder="Search..." value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#1a1a1a] border border-[#333] rounded-md py-1.5 pl-8 pr-3 text-xs text-gray-200 focus:outline-none focus:border-pink-500/60 transition-colors"
            />
          </div>
        )}
        
        {/* Categories */}
        <div className="flex-1 overflow-y-auto px-2 py-1 space-y-0.5 custom-scrollbar">
          {CATEGORIES.map(cat => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`w-full flex items-center ${isSidebarMinimized ? 'justify-center px-0' : 'px-3'} py-2 rounded-md text-xs transition-all duration-150 cursor-pointer ${
                activeCategory === cat 
                  ? 'bg-[#222] text-white font-semibold border-l-2 border-pink-500' 
                  : 'text-gray-400 hover:bg-[#1a1a1a] hover:text-gray-200 border-l-2 border-transparent'
              }`}
              title={isSidebarMinimized ? cat : undefined}
            >
              {!isSidebarMinimized ? cat : cat.charAt(0).toUpperCase()}
            </button>
          ))}
        </div>

        {/* Bottom Controls */}
        <div className="px-2 py-2 border-t border-[#222] space-y-2 mt-auto">
          <button 
            onClick={handleImport}
            className={`w-full bg-[#1a1a1a] border border-[#333] hover:border-pink-500/50 transition-colors py-1.5 rounded-md flex items-center ${isSidebarMinimized ? 'justify-center' : 'justify-center gap-1.5'} text-[10px] font-semibold tracking-wider uppercase cursor-pointer`}
            title="Import Files"
          >
            <FolderPlus size={12} />
            {!isSidebarMinimized && <span>Import</span>}
          </button>

          {!isSidebarMinimized && (
            <div className="flex gap-2">
              <div className="flex-1 space-y-0.5">
                <span className="text-[9px] text-gray-500 uppercase tracking-widest font-bold">Vol</span>
                <input type="range" min="0" max="100" value={volume} 
                  onChange={(e) => setVolume(Number(e.target.value))}
                  className="w-full accent-pink-500 h-1 bg-[#222] rounded-lg appearance-none cursor-pointer"
                />
              </div>
              <div className="flex-1 space-y-0.5">
                <span className="text-[9px] text-gray-500 uppercase tracking-widest font-bold">Grid</span>
                <input type="range" min="2" max="8" value={gridSize} 
                  onChange={(e) => setGridSize(Number(e.target.value))}
                  className="w-full accent-violet-500 h-1 bg-[#222] rounded-lg appearance-none cursor-pointer"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ─── Main Grid ─── */}
      <div className="flex-1 flex flex-col relative overflow-hidden">
        <div className="flex-1 overflow-y-auto p-4 custom-scrollbar" onScroll={handleScroll} onContextMenu={(e) => e.preventDefault()}>
          
          {isLoading ? (
            <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${gridSize}, minmax(0, 1fr))` }}>
              {Array.from({ length: 12 }).map((_, i) => (
                <div key={i} className="aspect-square rounded-xl overflow-hidden bg-[#1a1a1a] animate-pulse">
                  <div className="w-full h-full bg-gradient-to-br from-[#1a1a1a] via-[#222] to-[#1a1a1a]" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid gap-3 pb-24" style={{ gridTemplateColumns: `repeat(${gridSize}, minmax(0, 1fr))` }}>
              {currentFiles.map((file) => (
                <MediaItem 
                  key={file.id} file={file} volume={volume}
                  onClick={() => setSelectedFile(file)}
                  onDragStart={(e) => {
                    e.dataTransfer.setDragImage(new Image(), 0, 0)
                    window.api.dragFile(file.id)
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault(); e.stopPropagation()
                    setContextMenu({ x: e.pageX, y: e.pageY, file })
                  }}
                />
              ))}
              
              {/* Skeletons for Lazy Loading */}
              {visibleCount < filteredFiles.length && Array.from({ length: gridSize }).map((_, i) => (
                 <div key={`skel-${i}`} className="aspect-square rounded-xl overflow-hidden bg-[#1a1a1a] animate-pulse">
                    <div className="w-full h-full bg-gradient-to-br from-[#1a1a1a] via-[#222] to-[#1a1a1a]" />
                 </div>
              ))}

              {filteredFiles.length === 0 && (
                <div className="col-span-full flex flex-col items-center justify-center h-48 text-gray-500">
                  <p className="text-sm">No files found.</p>
                  <button onClick={handleImport} className="mt-2 text-xs text-pink-500 hover:text-pink-400 cursor-pointer">Import Some</button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ─── Dock Menu ─── */}
        {activeCategory === 'All' && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30">
            <nav className="flex gap-2 p-2 rounded-2xl neu-dark items-center justify-center border border-[#222]">
              {/* Sound */}
              <button 
                onClick={() => setDockFilter(dockFilter === 'audio' ? 'all' : 'audio')}
                className={`grid place-items-center w-9 h-9 rounded-xl flex-shrink-0 cursor-pointer transition-all duration-300 outline-none ${dockFilter === 'audio' ? 'neu-dark-inner text-pink-500' : 'text-gray-400 hover:text-white'}`} title="Sound">
                <svg className="w-1/2 h-1/2 fill-current" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
                  <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.063.922-2.063 2.063v4.874c0 1.141.922 2.063 2.063 2.063h1.932l4.5 4.5c.944.945 2.56.276 2.56-1.06V4.06zM17.78 7.22a.75.75 0 011.06 0 6.75 6.75 0 010 9.56.75.75 0 01-1.06-1.06 5.25 5.25 0 000-7.44.75.75 0 010-1.06zM20.97 4.03a.75.75 0 011.06 0 11.25 11.25 0 010 15.94.75.75 0 01-1.06-1.06 9.75 9.75 0 000-13.82.75.75 0 010-1.06z"/>
                </svg>
              </button>
              {/* Video */}
              <button 
                onClick={() => setDockFilter(dockFilter === 'video' ? 'all' : 'video')}
                className={`grid place-items-center w-9 h-9 rounded-xl flex-shrink-0 cursor-pointer transition-all duration-300 outline-none ${dockFilter === 'video' ? 'neu-dark-inner text-pink-500' : 'text-gray-400 hover:text-white'}`} title="Video">
                <svg className="w-1/2 h-1/2 fill-current" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
                  <path d="M4.5 4.5a3 3 0 00-3 3v9a3 3 0 003 3h9a3 3 0 003-3v-9a3 3 0 00-3-3h-9zM17.54 8.708l4.01-2.673A1 1 0 0123 6.87v10.26a1 1 0 01-1.45.894l-4.01-2.673a1 1 0 01-.44-.832V9.54a1 1 0 01.43-.832z"/>
                </svg>
              </button>
              {/* Image */}
              <button 
                onClick={() => setDockFilter(dockFilter === 'image' ? 'all' : 'image')}
                className={`grid place-items-center w-9 h-9 rounded-xl flex-shrink-0 cursor-pointer transition-all duration-300 outline-none ${dockFilter === 'image' ? 'neu-dark-inner text-pink-500' : 'text-gray-400 hover:text-white'}`} title="Image">
                <svg className="w-1/2 h-1/2 fill-current" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
                  <path d="M11.47 2.47a.75.75 0 011.06 0l4.5 4.5a.75.75 0 01-1.06 1.06l-3.22-3.22V16.5a.75.75 0 01-1.5 0V4.81L8.03 8.03a.75.75 0 01-1.06-1.06l4.5-4.5zM3 15.75a.75.75 0 01.75.75v2.25a1.5 1.5 0 001.5 1.5h13.5a1.5 1.5 0 001.5-1.5V16.5a.75.75 0 011.5 0v2.25a3 3 0 01-3 3H5.25a3 3 0 01-3-3V16.5a.75.75 0 01.75-.75z"/>
                  <path d="M19.5 13.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z" />
                  <path fillRule="evenodd" d="M1.5 6a3 3 0 013-3h15a3 3 0 013 3v12a3 3 0 01-3 3h-15a3 3 0 01-3-3V6zm3-1.5A1.5 1.5 0 003 6v12a1.5 1.5 0 001.5 1.5h15a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5h-15zm6.75 9.75a.75.75 0 00-1.06 0l-3 3a.75.75 0 101.06 1.06l2.47-2.47 4.97 4.97a.75.75 0 101.06-1.06l-5.5-5.5z" clipRule="evenodd"/>
                </svg>
              </button>
            </nav>
          </div>
        )}
        
        {/* Notification */}
        <div className={`absolute top-4 right-4 bg-[#222] border border-[#333] text-white px-5 py-2.5 rounded-lg shadow-2xl transition-all duration-300 z-50 ${notification.visible ? 'translate-x-0 opacity-100' : 'translate-x-6 opacity-0 pointer-events-none'}`}>
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-pink-500" />
            <span className="font-medium text-xs">{notification.message}</span>
          </div>
        </div>
      </div>

      {/* ─── Rightbar Player ─── */}
      <div className={`${selectedFile ? 'w-[300px] border-l border-[#222]' : 'w-0'} transition-all duration-300 bg-[#151515] flex flex-col shrink-0 z-40 overflow-hidden relative`}>
        {selectedFile && (
          <div className="absolute top-2 right-2 z-50">
            <button onClick={() => setSelectedFile(null)} className="p-1.5 rounded-full hover:bg-[#222] text-gray-400 hover:text-white transition-colors cursor-pointer">
              <X size={16} />
            </button>
          </div>
        )}
        {selectedFile && <PlayerPanel key={selectedFile.id} file={selectedFile} volume={volume} />}
      </div>

      {/* ─── Context Menu ─── */}
      {contextMenu && (
        <div 
          className="fixed bg-[#1a1a1a] border border-[#333] rounded-lg shadow-2xl overflow-hidden z-50 w-44 py-1"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
        >
          <button onClick={() => handleCopy(contextMenu.file.id)}
            className="w-full text-left px-3 py-2 hover:bg-[#333] flex items-center gap-2 text-xs text-gray-200 transition-colors cursor-pointer">
            <Copy size={14} /> Copy
          </button>
          <button onClick={() => handleExport(contextMenu.file.id)}
            className="w-full text-left px-3 py-2 hover:bg-[#333] flex items-center gap-2 text-xs text-gray-200 transition-colors cursor-pointer">
            <Download size={14} /> Export To
          </button>
          {!contextMenu.file.isBundled && (
            <>
              <div className="h-px bg-[#333] my-0.5" />
              <button onClick={() => handleDelete(contextMenu.file.id)}
                className="w-full text-left px-3 py-2 hover:bg-[#333] flex items-center gap-2 text-xs text-red-400 hover:text-red-300 transition-colors cursor-pointer">
                <Trash2 size={14} /> Delete
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

/* ─── Media Grid Item ─── */
function MediaItem({ file, volume, onContextMenu, onClick, onDragStart }: { file: MediaFile, volume: number, onContextMenu: (e: any) => void, onClick: () => void, onDragStart: (e: any) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const audioRef = useRef<HTMLAudioElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animationRef = useRef<number>()
  const analyzerContextRef = useRef<any>(null)
  const [mediaLoaded, setMediaLoaded] = useState(false)
  
  const src = `media://${file.path.replace(/\\/g, '/')}`

  useEffect(() => {
    if (videoRef.current) videoRef.current.volume = volume / 100
    if (audioRef.current) audioRef.current.volume = volume / 100
  }, [volume])

  useEffect(() => { setMediaLoaded(false) }, [file.id])

  const setupAudioContext = () => {
    if (!audioRef.current || analyzerContextRef.current) return
    try {
      const ctx = getSharedAudioContext()
      const analyzer = ctx.createAnalyser()
      analyzer.fftSize = 64
      const source = ctx.createMediaElementSource(audioRef.current)
      source.connect(analyzer)
      analyzer.connect(ctx.destination)
      analyzerContextRef.current = { ctx, analyzer, source }
    } catch (e) {}
  }

  const drawVisualizer = () => {
    if (!canvasRef.current || !analyzerContextRef.current) return
    const { analyzer } = analyzerContextRef.current
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const bufferLength = analyzer.frequencyBinCount
    const dataArray = new Uint8Array(bufferLength)

    const draw = () => {
      if (!analyzerContextRef.current) return
      analyzer.getByteFrequencyData(dataArray)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      const barWidth = (canvas.width / bufferLength) * 2.5
      let x = 0
      for (let i = 0; i < bufferLength; i++) {
        const barHeight = (dataArray[i] / 255) * canvas.height
        ctx.fillStyle = `rgba(${236 - i*2},${72 + i*3},${153 + i*4}, 0.8)`
        ctx.beginPath()
        ctx.roundRect(x, canvas.height - barHeight, barWidth - 1, barHeight, [3, 3, 0, 0])
        ctx.fill()
        x += barWidth + 1
      }
      animationRef.current = requestAnimationFrame(draw)
    }
    draw()
  }

  const handleMouseEnter = () => {
    if (file.type === 'video' && videoRef.current) {
      videoRef.current.play().catch(() => {})
    } else if (file.type === 'audio' && audioRef.current) {
      setupAudioContext()
      if (analyzerContextRef.current?.ctx.state === 'suspended') analyzerContextRef.current.ctx.resume()
      audioRef.current.play().catch(() => {})
      drawVisualizer()
    }
  }

  const handleMouseLeave = () => {
    if (file.type === 'video' && videoRef.current) {
      videoRef.current.pause(); videoRef.current.currentTime = 0
    } else if (file.type === 'audio' && audioRef.current) {
      audioRef.current.pause(); audioRef.current.currentTime = 0
      if (animationRef.current) cancelAnimationFrame(animationRef.current)
      if (canvasRef.current) {
        const ctx = canvasRef.current.getContext('2d')
        ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height)
      }
    }
  }

  return (
    <div 
      className="relative overflow-hidden rounded-xl aspect-square bg-gray-900 group shadow-md border border-[#222] cursor-pointer hover:border-pink-500/40 transition-colors"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onContextMenu={onContextMenu}
      onClick={onClick}
      draggable
      onDragStart={onDragStart}
    >
      {!mediaLoaded && (
        <div className="absolute inset-0 z-20 bg-[#1a1a1a] animate-pulse">
          <div className="w-full h-full bg-gradient-to-br from-[#1a1a1a] via-[#252525] to-[#1a1a1a]" />
        </div>
      )}

      {file.type === 'video' ? (
        <video 
          ref={videoRef} src={src} loop muted={false}
          onLoadedData={() => setMediaLoaded(true)}
          className="w-full h-full object-cover transition-all duration-500 ease-in-out brightness-50 saturate-0 group-hover:brightness-100 group-hover:saturate-100 group-hover:scale-105"
        />
      ) : file.type === 'image' ? (
        <img 
          src={src} 
          onLoad={() => setMediaLoaded(true)}
          className="w-full h-full object-cover transition-all duration-500 ease-in-out brightness-50 saturate-0 group-hover:brightness-100 group-hover:saturate-100 group-hover:scale-105"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center bg-[#111] transition-all duration-500 brightness-50 saturate-0 group-hover:brightness-100 group-hover:saturate-100 group-hover:scale-105"
          onLoad={() => setMediaLoaded(true)}
          ref={() => { setTimeout(() => setMediaLoaded(true), 100) }}
        >
          <audio ref={audioRef} src={src} loop crossOrigin="anonymous" />
          <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-violet-500 to-fuchsia-500 flex items-center justify-center mb-3 transition-transform group-hover:scale-110 shadow-[0_0_12px_rgba(236,72,153,0.4)]">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>
          </div>
          <canvas ref={canvasRef} className="w-full h-1/3 absolute bottom-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" width={200} height={50} />
        </div>
      )}

      {/* Name overlay */}
      <div className="absolute top-0 left-0 right-0 p-2 bg-gradient-to-b from-black/80 to-transparent pointer-events-none z-10">
        <p className="text-[10px] font-medium text-white truncate drop-shadow-md">{file.name}</p>
        <p className="text-[9px] text-gray-400 capitalize">{file.category}</p>
      </div>
    </div>
  )
}

/* ─── Rightbar Player ─── */
function PlayerPanel({ file, volume }: { file: MediaFile, volume: number }) {
  const mediaRef = useRef<HTMLMediaElement>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const src = `media://${file.path.replace(/\\/g, '/')}`

  useEffect(() => {
    setIsPlaying(false); setProgress(0)
    if (mediaRef.current && (file.type === 'video' || file.type === 'audio')) {
      mediaRef.current.volume = volume / 100
      mediaRef.current.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false))
    }
  }, [file])

  useEffect(() => { if (mediaRef.current) mediaRef.current.volume = volume / 100 }, [volume])

  const togglePlay = () => {
    if (!mediaRef.current) return
    if (isPlaying) { mediaRef.current.pause(); setIsPlaying(false) }
    else { mediaRef.current.play(); setIsPlaying(true) }
  }

  const handleTimeUpdate = () => {
    if (mediaRef.current) setProgress((mediaRef.current.currentTime / mediaRef.current.duration) * 100 || 0)
  }

  const handleSeek = (e: any) => {
    if (mediaRef.current) {
      const rect = e.currentTarget.getBoundingClientRect()
      mediaRef.current.currentTime = ((e.clientX - rect.left) / rect.width) * mediaRef.current.duration
    }
  }

  return (
    <div className="w-full h-full relative overflow-hidden bg-black group">
      
      {/* Name and Category Header (Overlaid inside) */}
      <div className="absolute top-0 left-0 right-0 p-6 pt-12 bg-gradient-to-b from-black/90 to-transparent pointer-events-none z-20 flex flex-col items-center text-center">
        <h2 className="text-lg font-bold text-white drop-shadow-md truncate w-full px-4">{file.name}</h2>
        <h3 className="text-xs text-pink-500 mt-1 tracking-widest uppercase font-bold drop-shadow-md">{file.category}</h3>
      </div>

      {/* Media Content */}
      {file.type === 'video' ? (
        <video ref={mediaRef as any} src={src} onTimeUpdate={handleTimeUpdate} onEnded={() => setIsPlaying(false)}
          className="w-full h-full object-cover" onClick={togglePlay} />
      ) : file.type === 'image' ? (
        <img src={src} className="w-full h-full object-cover" />
      ) : (
        <div className="w-full h-full bg-gradient-to-tr from-[#151515] to-[#1a1a1a] flex items-center justify-center relative overflow-hidden">
          <audio ref={mediaRef as any} src={src} onTimeUpdate={handleTimeUpdate} onEnded={() => setIsPlaying(false)} />
          
          {/* Subtle pulsating rings when playing */}
          {isPlaying && (
            <>
              <div className="absolute w-48 h-48 rounded-full bg-pink-500/5 animate-ping" style={{ animationDuration: '3s' }} />
              <div className="absolute w-32 h-32 rounded-full bg-violet-500/10 animate-ping" style={{ animationDuration: '2s' }} />
            </>
          )}

          {/* Clean Central Icon */}
          <div className={`w-24 h-24 rounded-full bg-gradient-to-tr from-[#222] to-[#333] border border-[#444] flex items-center justify-center shadow-2xl z-10 transition-transform duration-700 ${isPlaying ? 'scale-105' : 'scale-100'}`}>
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-gray-300">
              <path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle>
            </svg>
          </div>
        </div>
      )}

      {/* Overlaid Controls (Only for Video/Audio) */}
      {file.type !== 'image' && (
        <div className={`absolute bottom-0 left-0 right-0 p-6 pt-16 bg-gradient-to-t from-black/90 via-black/50 to-transparent transition-opacity duration-300 z-20 ${isPlaying ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'}`}>
          
          {/* Play Button */}
          <div className="flex justify-center mb-6">
            <button 
              className="w-14 h-14 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-lg border border-white/20 text-white flex items-center justify-center transition-all hover:scale-105 outline-none cursor-pointer shadow-[0_0_15px_rgba(0,0,0,0.5)]" 
              onClick={togglePlay}
            >
              {isPlaying ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" className="ml-1" />}
            </button>
          </div>

          {/* Progress Bar */}
          <div className="h-1.5 w-full bg-white/20 rounded-full cursor-pointer overflow-hidden backdrop-blur-sm" onClick={handleSeek}>
            <div className="h-full bg-gradient-to-r from-pink-500 to-violet-500 rounded-full transition-all duration-100" style={{ width: `${progress}%` }} />
          </div>
        </div>
      )}
    </div>
  )
}

export default App
