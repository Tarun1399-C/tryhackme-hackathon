import React, { useEffect, useMemo, useState } from "react";
import {
  Background,
  Controls,
  Edge,
  MarkerType,
  MiniMap,
  Node,
  ReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  HelpCircle,
  Layers,
  XCircle,
} from "lucide-react";
import type { DependencyGraphData, DependencyNodeData } from "../types/briefready";

interface DependencyGraphPanelProps {
  graph: DependencyGraphData;
  onJumpToQuestion: (questionId?: string | null) => void;
}

export const DependencyGraphPanel: React.FC<DependencyGraphPanelProps> = ({
  graph,
  onJumpToQuestion,
}) => {
  const [criticalOnly, setCriticalOnly] = useState(false);
  const [selectedNode, setSelectedNode] = useState<DependencyNodeData | null>(
    graph.nodes.find((n) => n.node_type === "decision" || n.node_type === "conflict") ||
      graph.nodes[0] ||
      null
  );

  // Sync selectedNode when graph updates after recalculation
  useEffect(() => {
    if (selectedNode) {
      const updated = graph.nodes.find((n) => n.id === selectedNode.id);
      if (updated) {
        setSelectedNode(updated);
        return;
      }
    }
    setSelectedNode(
      graph.nodes.find((n) => n.node_type === "decision" || n.node_type === "conflict") ||
        graph.nodes[0] ||
        null
    );
  }, [graph]);

  const visibleRawNodes = useMemo(() => {
    if (!criticalOnly) return graph.nodes;
    const criticalDecisions = graph.nodes.filter(
      (n) =>
        (n.node_type === "decision" || n.node_type === "conflict") &&
        n.priority === "CRITICAL"
    );
    const critIds = new Set(criticalDecisions.map((n) => n.id));
    const connectedIds = new Set<string>(critIds);
    for (const e of graph.edges) {
      if (critIds.has(e.source)) connectedIds.add(e.target);
      if (critIds.has(e.target)) connectedIds.add(e.source);
    }
    return graph.nodes.filter((n) => connectedIds.has(n.id));
  }, [graph, criticalOnly]);

  // Connected nodes & edges for highlighting when a node is selected
  const connectedSet = useMemo(() => {
    if (!selectedNode) return new Set<string>();
    const set = new Set<string>([selectedNode.id]);
    for (const e of graph.edges) {
      if (e.source === selectedNode.id) set.add(e.target);
      if (e.target === selectedNode.id) set.add(e.source);
    }
    return set;
  }, [graph.edges, selectedNode]);

  const rfNodes: Node[] = useMemo(() => {
    return visibleRawNodes.map((n) => {
      const isSelected = selectedNode?.id === n.id;
      const isConnected = connectedSet.has(n.id);
      const dimmed = Boolean(selectedNode && !isConnected);

      let borderColor = "#DCE7E1";
      let bgColor = "#FFFFFF";
      let badgeText = "CONFIRMED";
      let badgeColor = "#00796B";
      let borderStyle = "solid";

      if (n.node_type === "confirmed") {
        borderColor = "#00796B";
        bgColor = "#FFFFFF";
        badgeText = "CONFIRMED REQ";
        badgeColor = "#00796B";
      } else if (n.node_type === "conflict") {
        borderColor = "#BE123C";
        bgColor = "#FFF1F2";
        badgeText = "CONFLICT";
        badgeColor = "#BE123C";
      } else if (n.node_type === "decision") {
        borderColor = n.status === "missing" ? "#BE123C" : "#B45309";
        bgColor = n.status === "missing" ? "#FFF1F2" : "#FFFBEB";
        badgeText = n.status === "missing" ? "MISSING DECISION" : "UNCLEAR DECISION";
        badgeColor = n.status === "missing" ? "#BE123C" : "#B45309";
      } else {
        borderColor = "#009688";
        bgColor = "#EEF4F1";
        badgeText = "POTENTIAL IMPACT";
        badgeColor = "#004E40";
        borderStyle = "dashed";
      }

      return {
        id: n.id,
        position: n.position || { x: 0, y: 0 },
        data: {
          label: (
            <div className="text-left px-1 py-0.5">
              <div
                className="text-[9px] font-mono font-bold uppercase tracking-wider mb-0.5"
                style={{ color: badgeColor }}
              >
                {badgeText}
                {n.priority === "CRITICAL" && n.node_type !== "confirmed"
                  ? " · CRITICAL"
                  : ""}
              </div>
              <div className="text-xs font-semibold text-[#172923] leading-snug">
                {n.label}
              </div>
            </div>
          ),
        },
        style: {
          background: bgColor,
          color: "#172923",
          border: `2px ${borderStyle} ${isSelected ? "#004E40" : borderColor}`,
          borderRadius: "8px",
          padding: "8px 10px",
          width: 230,
          opacity: dimmed ? 0.38 : 1,
          boxShadow: isSelected
            ? "0 4px 12px rgba(0, 78, 64, 0.22)"
            : isConnected && selectedNode
            ? "0 2px 8px rgba(0, 121, 107, 0.14)"
            : "0 1px 2px rgba(23, 41, 35, 0.05)",
          cursor: "pointer",
          transition: "opacity 150ms ease, box-shadow 150ms ease",
        },
      };
    });
  }, [visibleRawNodes, selectedNode, connectedSet]);

  const rfEdges: Edge[] = useMemo(() => {
    const visibleIds = new Set(visibleRawNodes.map((n) => n.id));
    return graph.edges
      .filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target))
      .map((e) => {
        const isHighlightedEdge =
          selectedNode &&
          (e.source === selectedNode.id || e.target === selectedNode.id);
        const stroke =
          e.edge_type === "blocks" || e.edge_type === "conflicts"
            ? "#BE123C"
            : e.edge_type === "supports"
            ? "#00796B"
            : "#009688";
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          label: e.label,
          animated: Boolean(e.animated && (!selectedNode || isHighlightedEdge)),
          style: {
            stroke,
            strokeWidth: isHighlightedEdge ? 2.6 : 1.5,
            opacity: selectedNode && !isHighlightedEdge ? 0.22 : 1,
          },
          labelStyle: {
            fill: "#172923",
            fontSize: 10,
            fontFamily: "JetBrains Mono",
            opacity: selectedNode && !isHighlightedEdge ? 0.3 : 1,
          },
          labelBgStyle: { fill: "#F7FAF9", fillOpacity: 0.9 },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: stroke,
          },
        };
      });
  }, [graph.edges, visibleRawNodes, selectedNode]);

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[#172923] flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-[#00796B]" />
            Requirement Dependency Intelligence
          </h3>
          <p className="text-xs text-[#64756E] mt-0.5">{graph.summary}</p>
        </div>

        <div className="flex items-center gap-2">
          {selectedNode && (
            <button
              type="button"
              onClick={() => setSelectedNode(null)}
              className="px-3 py-1.5 rounded-md text-xs font-medium bg-[#FFFFFF] text-[#64756E] border border-[#DCE7E1] hover:text-[#172923]"
            >
              Clear Highlight
            </button>
          )}
          <button
            type="button"
            onClick={() => setCriticalOnly((prev) => !prev)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
              criticalOnly
                ? "bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]"
                : "bg-[#FFFFFF] text-[#00796B] border-[#00796B] hover:bg-[#EEF4F1]"
            }`}
          >
            {criticalOnly ? "Showing Critical Blockers Only" : "Filter: Critical Blockers"}
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] px-1 text-[#64756E]">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm border-2 border-[#00796B] bg-[#FFFFFF]" />
          Confirmed Requirement
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm border-2 border-[#BE123C] bg-[#FFF1F2]" />
          Missing Decision / Conflict
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm border-2 border-[#B45309] bg-[#FFFBEB]" />
          Unclear Requirement
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm border-2 border-dashed border-[#009688] bg-[#EEF4F1]" />
          Potentially Affected Component (Not Confirmed)
        </span>
      </div>

      {/* Graph + Inspector Grid */}
      <div className="grid lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 h-[480px] rounded-lg bg-[#F7FAF9] border border-[#DCE7E1] overflow-hidden">
          {rfNodes.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-[#64756E]">
              No dependency nodes match the current filter.
            </div>
          ) : (
            <ReactFlow
              nodes={rfNodes}
              edges={rfEdges}
              fitView
              fitViewOptions={{ padding: 0.2 }}
              onNodeClick={(_, node) => {
                const found = graph.nodes.find((gn) => gn.id === node.id) || null;
                setSelectedNode(found);
              }}
            >
              <Background color="#B2DFDB" gap={24} size={1.2} />
              <Controls />
              <MiniMap
                nodeColor={(n) => {
                  const found = graph.nodes.find((gn) => gn.id === n.id);
                  if (found?.node_type === "confirmed") return "#00796B";
                  if (found?.node_type === "component") return "#4DB6AC";
                  return "#BE123C";
                }}
              />
            </ReactFlow>
          )}
        </div>

        {/* Node Inspector Panel */}
        <div className="lg:col-span-4 rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] p-4 flex flex-col justify-between">
          {selectedNode ? (
            <div className="space-y-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-mono uppercase">
                  {selectedNode.node_type === "confirmed" ? (
                    <CheckCircle2 className="w-4 h-4 text-[#00796B]" />
                  ) : selectedNode.node_type === "conflict" ? (
                    <AlertOctagon className="w-4 h-4 text-[#BE123C]" />
                  ) : selectedNode.node_type === "component" ? (
                    <Layers className="w-4 h-4 text-[#009688]" />
                  ) : selectedNode.status === "missing" ? (
                    <XCircle className="w-4 h-4 text-[#BE123C]" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-[#B45309]" />
                  )}
                  <span className="text-[#00796B] font-semibold">
                    {selectedNode.node_type === "component"
                      ? "Potential Impact Node"
                      : selectedNode.status.toUpperCase()}
                  </span>
                </div>
                <h4 className="text-base font-semibold text-[#172923] mt-1">
                  {selectedNode.label}
                </h4>
              </div>

              <p className="text-xs text-[#64756E] leading-relaxed bg-[#F7FAF9] border border-[#DCE7E1] rounded-md p-3">
                {selectedNode.description}
              </p>

              {selectedNode.source_phrase && (
                <div className="rounded-md bg-[#F7FAF9] border border-[#DCE7E1] p-3">
                  <div className="text-[10px] font-mono uppercase text-[#64756E] mb-1">
                    Source Context
                  </div>
                  <p className="text-xs text-[#172923] italic">
                    &ldquo;{selectedNode.source_phrase}&rdquo;
                  </p>
                </div>
              )}

              {selectedNode.affects.length > 0 && (
                <div>
                  <div className="text-[11px] font-mono uppercase text-[#64756E] mb-1.5">
                    Potentially Affected Components ({selectedNode.affects.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedNode.affects.map((comp, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-1 rounded text-[11px] bg-[#EEF4F1] border border-[#B2DFDB] text-[#004E40] font-medium"
                      >
                        {comp}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {selectedNode.affected_by.length > 0 && (
                <div>
                  <div className="text-[11px] font-mono uppercase text-[#BE123C] mb-1.5">
                    Influenced By Unresolved Decisions
                  </div>
                  <div className="space-y-1.5">
                    {selectedNode.affected_by.map((dec, idx) => (
                      <div
                        key={idx}
                        className="px-2.5 py-1.5 rounded text-xs bg-[#FFF1F2] border border-[#FECDD3] text-[#172923]"
                      >
                        {dec}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="text-xs text-[#64756E]">
              Click any node in the graph to highlight connected components and inspect
              downstream impacts.
            </div>
          )}

          {selectedNode?.linked_question_id && (
            <button
              type="button"
              onClick={() => onJumpToQuestion(selectedNode.linked_question_id)}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-md text-xs font-medium bg-[#00796B] hover:bg-[#004E40] text-white transition-colors"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              Inspect Client Question ({selectedNode.linked_question_id})
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
