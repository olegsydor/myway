import { focusDeleteDialogAction } from "./deleteDialogKeyboard";
import { useEffect, useRef, useState } from "react";
import { EditorPicker } from "../shell/EditorPicker";
import { Icon } from "../shell/Icon";
import { ANNOTATION_COLORS, SHAPE_INKS } from "./annotationStyles";
import type { AnnotationWorkspace } from "./useAnnotationWorkspace";
import { ANNOTATION_METADATA_LIMIT, annotationNameOnOneLine, normalizeAnnotationMetadata, shapeLabel,
  type Annotation, type AnnotationColor } from "../shared/annotations";

type MetadataField = keyof typeof ANNOTATION_METADATA_LIMIT;

function ShapeMetadataField({ field, value, onUpdate }: {
  field: MetadataField; value?: string; onUpdate: (value: string | undefined) => void;
}) {
  const [draft, setDraft] = useState(value ?? "");
  const [error, setError] = useState("");
  const composing = useRef(false);
  const localValue = useRef(value);
  useEffect(() => {
    if (value !== localValue.current) {
      localValue.current = value;
      setDraft(value ?? "");
      setError("");
    }
  }, [value]);
  function update(raw: string) {
    setDraft(raw);
    if (composing.current) return;
    try {
      const normalized = normalizeAnnotationMetadata(field, raw);
      localValue.current = normalized;
      onUpdate(normalized);
      setError("");
    } catch {
      setError(`Use valid text up to ${ANNOTATION_METADATA_LIMIT[field]} characters.`);
    }
  }
  const props = {
    value: draft,
    "aria-invalid": Boolean(error),
    onBlur: () => { composing.current = false; setDraft(localValue.current ?? ""); setError(""); },
    onCompositionStart: () => { composing.current = true; },
    onCompositionEnd: (event: React.CompositionEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      composing.current = false;
      update(event.currentTarget.value);
    },
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => update(event.currentTarget.value),
  };
  return <label data-annotation-metadata>
    <span>{field === "name" ? "Name" : "Description"}<small>{[...draft].length} / {ANNOTATION_METADATA_LIMIT[field]}</small></span>
    {field === "name" ? <input type="text" {...props} onPaste={(event) => {
      const input = event.currentTarget;
      const text = event.clipboardData.getData("text");
      // HTML inputs remove line breaks themselves. Turn them into spaces first.
      const singleLine = annotationNameOnOneLine(text);
      if (singleLine === text) return;
      event.preventDefault();
      const start = input.selectionStart ?? draft.length;
      const end = input.selectionEnd ?? start;
      update(draft.slice(0, start) + singleLine + draft.slice(end));
      requestAnimationFrame(() => input.setSelectionRange(start + singleLine.length, start + singleLine.length));
    }} /> : <textarea rows={4} {...props} />}
    {error && <span className="error" role="alert">{error}</span>}
  </label>;
}

export type AnnotationDragMode = "move" | "pan";

const pan = "Pan canvas by default", move = "Move annotations by default";
function canvasFocus() {
  globalThis.document?.querySelector<HTMLElement>(".react-flow-container")?.focus({preventScroll:true});
}

export function AnnotationControls({ annotations, workspace, locked, planCeiling, dragMode, onDragModeChange,
  count, hidden, showAll, moveLocked, focus, close }: {
  annotations: Annotation[];
  workspace: AnnotationWorkspace;
  locked: boolean;
  planCeiling?: number | null;
  dragMode: AnnotationDragMode;
  onDragModeChange: (mode: AnnotationDragMode) => void;
  count:number; hidden:number; showAll:()=>void; moveLocked:boolean;
  focus:(item:Annotation)=>void; close:()=>void;
}) {
  if (workspace.mode !== "annotation") return null;
  const atLimit = planCeiling != null && annotations.length >= planCeiling;
  const { tool, selected, armed, moving, editor } = workspace;
  const item = tool === "select" && !editor ? selected : null;
  const shape = item && item.kind !== "text" ? item : null;
  const busy = locked || workspace.gestureActive || Boolean(workspace.deleteTarget);
  const active = armed || !!moving;
  const title = (a:Annotation) => a.kind === "text" ? a.text : a.name || "Untitled " + a.kind;
  const labels = new Set<string>(), duplicates = new Set<string>();
  for (const a of annotations) {
    if (labels.has(title(a))) duplicates.add(title(a));
    labels.add(title(a));
  }
  return <div className="inspector graph-editor annotation-controls">
    <div className="inspector-top"><Icon name="note"/>Annotations
      <button aria-label="Close" onClick={close}><Icon name="close"/></button>
    </div>
    <div className="inspector-body">
      <fieldset disabled={busy} className="note-row" aria-label="Annotation tools">
        {(["rectangle","ellipse","text"] as const).map(t=><button key={t} className={tool===t?"primary":"outline"}
          aria-pressed={tool===t} disabled={atLimit} onClick={()=>{
            workspace.setActiveTool(tool===t?"select":t); canvasFocus();
          }}>{t==="text"?"Text":shapeLabel(t)}</button>)}
      </fieldset>
      {atLimit && <small>Annotation limit reached ({planCeiling}).</small>}
      {item ? <fieldset key={item.id} disabled={busy}>
        {shape && <>
          <ShapeMetadataField field="name" value={shape.name} onUpdate={name=>workspace.updateShape({name})}/>
          <ShapeMetadataField field="description" value={shape.description} onUpdate={description=>workspace.updateShape({description})}/>
        </>}
        {item.kind==="text" && <button className="note-edit outline" onClick={()=>workspace.editText(item.id)}>Edit text</button>}
        <div className="note-row">
          {shape ? <>
            <div><EditorPicker label="Fill" codes={["none","light","medium"]} value={shape.fill}
              choose={(fill:string)=>workspace.updateShape({fill:fill as typeof shape.fill})}/></div>
            <div><EditorPicker label="Border" codes={["thin","normal","thick"]} value={shape.border}
              choose={(border:string)=>workspace.updateShape({border:border as typeof shape.border})}/></div>
          </> : item.kind==="text" && <div><EditorPicker label="Size" codes={["small","medium","large"]} value={item.size}
            choose={(size:string)=>workspace.setTextStyle({size:size as typeof item.size})}/></div>}
        </div>
        <div className="note-colors" role="group" aria-label="Color">Color
          {(Object.keys(ANNOTATION_COLORS) as AnnotationColor[]).map(color=>
            <button key={color} title={color} aria-label={color} aria-pressed={item.color===color}
              style={{background:shape?SHAPE_INKS[color]:ANNOTATION_COLORS[color]}}
              onClick={()=>shape?workspace.updateShape({color}):workspace.setTextStyle({color})}/>)}
        </div>
        <div className="note-row">
          <button className="primary" onClick={()=>workspace.switchMode("graph")}>Done</button>
          <button className="outline" onClick={()=>focus(item)}>Focus</button>
          <button className="danger" aria-label={"Delete "+item.kind} onClick={workspace.requestDelete}>Delete</button>
        </div>
        {shape && <div className="note-move">
          <button className={active?"primary":"outline"} disabled={moveLocked || !count || hidden===count}
            aria-pressed={active} onClick={()=>{workspace.arm(active?null:shape.id);canvasFocus()}}>Move with items</button>
          <small role="status">{moveLocked ? "Unlock movement first." : !count ? "No items fully inside." :
            <>{count} {count===1?"item":"items"} will move{hidden>0 && " · "+hidden+" hidden by filters"}
            {active && <><br/>{armed ? "Drag or use arrows (10), Shift + arrows (50). Changes apply immediately. Esc to undo this move." : "Release to confirm. Esc to cancel."}</>}</>}</small>
          {!moveLocked && count>0 && hidden===count && <button className="outline" onClick={showAll}>Show all types</button>}
        </div>}
      </fieldset> : <div className="note-intro">
        {editor ? "Enter adds a line break." : tool==="select" ? "Select an annotation or draw a new one." :
          tool==="text" ? "Click the map to place text. Esc to cancel." : "Drag on the map to draw a "+tool+". Esc to cancel."}
        <button className="outline" disabled={busy} onClick={()=>workspace.switchMode("graph")}>Done</button>
      </div>}
      {workspace.error && !editor && <small role="alert">{workspace.error}</small>}
      <fieldset disabled={busy || !!editor}>
        <EditorPicker label="Drag behavior" value={dragMode==="pan"?pan:move} codes={[move,pan]}
          choose={(v:string)=>{
            workspace.arm(null);
            onDragModeChange(v===pan?"pan":"move");
            if (shape) canvasFocus();
          }}/>
        <small>Hold Space to reverse. Alt / Option + click cycles through overlaps.</small>
      </fieldset>
      <hr/><h3>In this layout</h3>
      {annotations.map(a=><button className="note-entry" key={a.id} title={title(a)+" · "+a.id}
        disabled={busy || !!editor} aria-pressed={item?.id===a.id} onClick={e=>{
          workspace.setActiveTool("select"); workspace.selectAt(a.id); focus(a);
          e.currentTarget.closest(".inspector-body")?.scrollTo(0,0);
        }}>
        <i className={a.kind} style={{background:SHAPE_INKS[a.color]}}>{a.kind==="text"?"T":""}</i>
        <span>{title(a)}{duplicates.has(title(a)) && <small> · #{a.id.slice(-8)}</small>}</span>
      </button>)}
    </div>
  </div>;
}

export function AnnotationDeleteDialog({ workspace, locked }: { workspace: AnnotationWorkspace; locked: boolean }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const open = Boolean(workspace.deleteTarget);
  const kind = workspace.deleteTarget?.kind ?? "rectangle";
  const label = kind === "text" ? "text" : shapeLabel(kind).toLowerCase();
  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && !dialog?.open) { dialog?.showModal(); cancelRef.current?.focus(); }
    else if (!open && dialog?.open) dialog.close();
  }, [open]);
  return <dialog ref={dialogRef} className="layout-dialog" aria-labelledby="annotation-delete-title"
    onCancel={(event) => { event.preventDefault(); if (!locked) workspace.cancelDelete(); }}>
    <h2 id="annotation-delete-title">Delete {label}</h2>
    <p>{workspace.deleteTarget?.kind === "text" ? `Remove “${[...workspace.deleteTarget.text].slice(0, 80).join("")}${[...workspace.deleteTarget.text].length > 80 ? "…" : ""}” from the layout?`
      : `Remove this ${label} from the layout?`} Save layout to keep the change.</p>
    <div className="layout-dialog-actions" onKeyDown={event =>
      focusDeleteDialogAction(event, locked, cancelRef.current, deleteRef.current)}>
      <button ref={cancelRef} type="button" disabled={locked} onClick={workspace.cancelDelete}>Cancel</button>
      <button ref={deleteRef} className="mw-action-danger" type="button" disabled={locked} onClick={workspace.confirmDelete}>Delete</button>
    </div>
  </dialog>;
}

export function WorkspaceModeSwitch({ workspace, locked }: { workspace: AnnotationWorkspace; locked: boolean }) {
  return (
    <div className="annotation-button-row" role="group" aria-label="Workspace mode">
      <button type="button" aria-pressed={workspace.mode === "graph"} disabled={locked || Boolean(workspace.deleteTarget)}
        onClick={() => workspace.switchMode("graph")}>Graph</button>
      <button type="button" aria-pressed={workspace.mode === "annotation"} disabled={locked || Boolean(workspace.deleteTarget)}
        onClick={() => workspace.switchMode("annotation")}>Annotation</button>
    </div>
  );
}
