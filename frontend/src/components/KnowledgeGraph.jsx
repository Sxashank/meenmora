import React, { useEffect, useRef, useState } from "react";
import { Share2, RefreshCw } from "lucide-react";

export default function KnowledgeGraph({ graphData, onNodeClick }) {
  const svgRef = useRef(null);
  const [nodes, setNodes] = useState([]);
  const [links, setLinks] = useState([]);
  const [draggedNode, setDraggedNode] = useState(null);
  const [hoveredNode, setHoveredNode] = useState(null);
  const [zoomScale, setZoomScale] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });

  // Width and Height of graph container
  const width = 800;
  const height = 400;

  // Initialize nodes and links with random positions if not present
  useEffect(() => {
    if (!graphData || !graphData.nodes) return;

    // Create a map to preserve positions if nodes already existed
    const existingPos = new Map(nodes.map(n => [n.id, { x: n.x, y: n.y, vx: n.vx, vy: n.vy }]));

    const initNodes = graphData.nodes.map((node) => {
      const prev = existingPos.get(node.id);
      return {
        ...node,
        x: prev ? prev.x : width / 2 + (Math.random() - 0.5) * 150,
        y: prev ? prev.y : height / 2 + (Math.random() - 0.5) * 150,
        vx: prev ? prev.vx : 0,
        vy: prev ? prev.vy : 0,
        r: node.label === "PERSON" ? 8 : node.label === "ORG" ? 10 : 7
      };
    });

    const initLinks = graphData.links.map((link) => {
      return {
        ...link,
        sourceNode: initNodes.find((n) => n.id === link.source),
        targetNode: initNodes.find((n) => n.id === link.target)
      };
    }).filter(l => l.sourceNode && l.targetNode);

    setNodes(initNodes);
    setLinks(initLinks);
  }, [graphData]);

  // Basic Force-Directed Physics Simulation Loop
  useEffect(() => {
    if (nodes.length === 0) return;

    let animationFrameId;

    const tick = () => {
      // 1. Repulsion (Coulomb's Law) - Nodes push each other away
      for (let i = 0; i < nodes.length; i++) {
        const n1 = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const n2 = nodes[j];
          const dx = n2.x - n1.x;
          const dy = n2.y - n1.y;
          const distSq = dx * dx + dy * dy + 0.1;
          const dist = Math.sqrt(distSq);

          if (dist < 200) {
            // Force strength
            const force = (200 - dist) * 0.08;
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;

            if (n1 !== draggedNode) {
              n1.vx -= fx;
              n1.vy -= fy;
            }
            if (n2 !== draggedNode) {
              n2.vx += fx;
              n2.vy += fy;
            }
          }
        }
      }

      // 2. Attraction (Hooke's Law) - Linked nodes pull together
      links.forEach((link) => {
        const n1 = link.sourceNode;
        const n2 = link.targetNode;
        const dx = n2.x - n1.x;
        const dy = n2.y - n1.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 0.1;
        const restLength = 80;
        const k = 0.05; // Spring constant
        const force = (dist - restLength) * k;

        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;

        if (n1 !== draggedNode) {
          n1.vx += fx;
          n1.vy += fy;
        }
        if (n2 !== draggedNode) {
          n2.vx -= fx;
          n2.vy -= fy;
        }
      });

      // 3. Gravity/Center Pull
      const centerX = width / 2;
      const centerY = height / 2;
      nodes.forEach((node) => {
        if (node === draggedNode) return;
        const dx = centerX - node.x;
        const dy = centerY - node.y;
        node.vx += dx * 0.01;
        node.vy += dy * 0.01;

        // Friction / Damping
        node.vx *= 0.85;
        node.vy *= 0.85;

        // Update positions
        node.x += node.vx;
        node.y += node.vy;

        // Keep inside boundaries
        node.x = Math.max(20, Math.min(width - 20, node.x));
        node.y = Math.max(20, Math.min(height - 20, node.y));
      });

      setNodes([...nodes]);
      animationFrameId = requestAnimationFrame(tick);
    };

    animationFrameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animationFrameId);
  }, [nodes, links, draggedNode]);

  // Drag Handlers
  const handleMouseDown = (e, node) => {
    e.stopPropagation();
    setDraggedNode(node);
  };

  const handleMouseMove = (e) => {
    if (draggedNode && svgRef.current) {
      const rect = svgRef.current.getBoundingClientRect();
      // Adjust coordinate space based on zoom and pan
      const rawX = e.clientX - rect.left;
      const rawY = e.clientY - rect.top;
      
      draggedNode.x = (rawX - panOffset.x) / zoomScale;
      draggedNode.y = (rawY - panOffset.y) / zoomScale;
      draggedNode.vx = 0;
      draggedNode.vy = 0;
      setNodes([...nodes]);
    } else if (isPanning) {
      setPanOffset({
        x: e.clientX - panStart.x,
        y: e.clientY - panStart.y
      });
    }
  };

  const handleMouseUp = () => {
    setDraggedNode(null);
    setIsPanning(false);
  };

  // Pan Handlers
  const handleSvgMouseDown = (e) => {
    if (e.target.tagName === "svg" || e.target.tagName === "rect") {
      setIsPanning(true);
      setPanStart({
        x: e.clientX - panOffset.x,
        y: e.clientY - panOffset.y
      });
    }
  };

  // Node styles depending on NER tag
  const getNodeColor = (label) => {
    switch (label) {
      case "PERSON":
        return "var(--accent-indigo)";
      case "ORG":
        return "var(--accent-violet)";
      case "GPE":
        return "var(--accent-emerald)";
      default:
        return "var(--accent-amber)";
    }
  };

  return (
    <div style={{ position: "relative" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <Share2 size={16} className="text-secondary" style={{ color: "var(--accent-violet)" }} />
          <span style={{ fontFamily: "var(--font-display)", fontWeight: "600" }}>Knowledge Graph Connections</span>
        </div>
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <button 
            className="filter-chip"
            style={{ padding: "0.25rem 0.5rem", fontSize: "0.75rem" }}
            onClick={() => {
              setZoomScale(1);
              setPanOffset({ x: 0, y: 0 });
            }}
          >
            Reset View
          </button>
        </div>
      </div>

      <div className="graph-canvas-container">
        <svg
          ref={svgRef}
          width="100%"
          height="100%"
          viewBox={`0 0 ${width} ${height}`}
          onMouseDown={handleSvgMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          {/* Background grid */}
          <rect width="100%" height="100%" fill="none" pointerEvents="all" />
          
          <g transform={`translate(${panOffset.x}, ${panOffset.y}) scale(${zoomScale})`}>
            {/* Draw Links */}
            {links.map((link, idx) => (
              <line
                key={idx}
                x1={link.sourceNode.x}
                y1={link.sourceNode.y}
                x2={link.targetNode.x}
                y2={link.targetNode.y}
                stroke="var(--border-muted)"
                strokeWidth={1 + link.weight * 0.5}
                opacity={0.4}
              />
            ))}

            {/* Draw Nodes */}
            {nodes.map((node) => (
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                onClick={() => onNodeClick(node.name)}
                onMouseEnter={() => setHoveredNode(node)}
                onMouseLeave={() => setHoveredNode(null)}
                style={{ cursor: "pointer" }}
              >
                {/* Core node */}
                <circle
                  r={node.r}
                  fill={getNodeColor(node.label)}
                  onMouseDown={(e) => handleMouseDown(e, node)}
                />
                
                {/* Node label text */}
                <text
                  y={node.r + 12}
                  textAnchor="middle"
                  fill={hoveredNode === node ? "var(--text-primary)" : "var(--text-secondary)"}
                  fontSize={10}
                  fontWeight={hoveredNode === node ? "bold" : "normal"}
                  style={{ pointerEvents: "none", transition: "fill 0.2s ease" }}
                >
                  {node.name}
                </text>
              </g>
            ))}
          </g>
        </svg>
        
        {nodes.length === 0 && (
          <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", color: "var(--text-muted)", fontSize: "0.9rem" }}>
            Add memories to start visualizing your personal knowledge graph.
          </div>
        )}
      </div>
    </div>
  );
}
