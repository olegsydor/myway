import { AnnotationTextEditor } from "./AnnotationTextEditor";
import { ViewportPortal, useViewport } from "@xyflow/react";
import type { Annotation, ShapeAnnotation } from "../shared/annotations";
import { SHAPE_INKS, ANNOTATION_COLORS, ANNOTATION_TEXT_SIZE, rectangleStyle } from "./annotationStyles";
import { RESIZE_HANDLES } from "./annotationInteraction";
import type { AnnotationWorkspace } from "./useAnnotationWorkspace";
import "./annotations.css";

export function AnnotationLayer({ annotations, workspace, locked, panThrough }: {
  annotations: Annotation[]; workspace: AnnotationWorkspace; locked: boolean; panThrough: boolean;
}) {
  const { zoom } = useViewport();
  const rectangles = annotations.filter((annotation): annotation is ShapeAnnotation => annotation.kind !== "text");
  const rectanglePreview = workspace.preview && workspace.preview.kind !== "text" ? workspace.preview : null;
  const displayed = rectangles.map((rectangle) => rectanglePreview?.id === rectangle.id ? rectanglePreview : rectangle);
  const newPreview = rectanglePreview && !rectangles.some((rectangle) => rectangle.id === rectanglePreview.id) ? rectanglePreview : null;
  const texts = annotations.filter((annotation) => annotation.kind === "text").map((annotation) =>
    workspace.preview?.kind === "text" && workspace.preview.id === annotation.id ? workspace.preview : annotation);
  const selectedText = texts.find((annotation) => annotation.id === workspace.selectedId);
  const selected = displayed.find((rectangle) => rectangle.id === workspace.selectedId) ?? newPreview;
  const interactive = workspace.mode === "annotation" && !locked;
  const panClass = panThrough ? "" : " nopan";
  return <ViewportPortal>
    <div className="annotation-rectangles" aria-hidden="true">
      {[...displayed, ...(newPreview ? [newPreview] : [])].map((rectangle) => {
        const style = rectangleStyle(rectangle);
        const ellipse = rectangle.kind === "ellipse";
        const w = rectangle.width * zoom, h = rectangle.height * zoom;
        const font = Math.min(19, Math.max(12, 17 * zoom));
        const outline = rectangle.border === "thin" && rectangle.fill !== "none"
          ? style.color + "40" : style.color;
        return <div key={rectangle.id} className={`annotation-rectangle-visual annotation-shape--${rectangle.kind}`}
          data-annotation-visual={rectangle.id}
          style={{ left: rectangle.x, top: rectangle.y, width: rectangle.width, height: rectangle.height,
            border: `${style.border}px solid ${outline}` }}>
          <div style={{ background: SHAPE_INKS[rectangle.color], opacity: style.opacity }} />
          {rectangle.name && w > 92 && h > 25 && <span className="annotation-shape-name"
            style={{ fontSize: font / zoom, top: (Math.min(Math.max(font+4, 30*zoom), 30, h*.6) - font) / zoom - style.border,
              marginInline: 16 / zoom - style.border, width: (w * (ellipse ? .6 : 1) - 32) / zoom }}>{rectangle.name}</span>}
        </div>;
      })}
    </div>
    <div className="annotation-texts" aria-hidden="true">
      {texts.filter((annotation) => annotation.id !== workspace.editor?.annotation.id).map((annotation) =>
        <div key={annotation.id} className={`annotation-text-visual${interactive ? " annotation-text-hit nodrag" + panClass : ""}`}
          data-annotation-visual={annotation.id} data-annotation-id={interactive ? annotation.id : undefined}
          onDoubleClick={interactive ? (event) => { event.stopPropagation(); workspace.editText(annotation.id); } : undefined}
          style={{ left: annotation.x, top: annotation.y, color: ANNOTATION_COLORS[annotation.color], fontSize: ANNOTATION_TEXT_SIZE[annotation.size] }}>
          {annotation.text}
        </div>)}
    </div>
    <div className="annotation-hit-targets" aria-hidden={!interactive}>
      {interactive && displayed.map((rectangle) => <div key={rectangle.id}
        data-moving={workspace.armed && workspace.selectedId===rectangle.id || undefined}
        className={`annotation-rectangle-hit annotation-shape--${rectangle.kind} nodrag${workspace.armed && workspace.selectedId===rectangle.id ? " nopan" : panClass}`} data-annotation-id={rectangle.id}
        style={{ left: rectangle.x, top: rectangle.y, width: rectangle.width, height: rectangle.height }} />)}
    </div>
    {workspace.mode === "annotation" && selectedText && !workspace.editor && <div
      className="annotation-text-selection" aria-hidden="true" style={{ left: selectedText.x, top: selectedText.y,
        fontSize: ANNOTATION_TEXT_SIZE[selectedText.size], outlineWidth: 2 / zoom }}>{selectedText.text}</div>}
    {workspace.mode === "annotation" && workspace.editor && <AnnotationTextEditor workspace={workspace} zoom={zoom} />}
    {workspace.mode === "annotation" && selected && <div className={`annotation-selection annotation-shape--${selected.kind}`} aria-hidden="true"
      style={{ left: selected.x, top: selected.y, width: selected.width, height: selected.height,
        outlineWidth: 2 / zoom }}>
      {interactive && !newPreview && RESIZE_HANDLES.map((handle) => <div key={handle}
        className={`annotation-resize-handle annotation-resize-handle--${handle} nodrag${panClass}`}
        data-annotation-id={selected.id} data-annotation-resize={handle}
        style={{ width: 10 / zoom, height: 10 / zoom, borderWidth: 1 / zoom }} />)}
    </div>}
  </ViewportPortal>;
}
