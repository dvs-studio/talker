  // @BM-09: TOUCH-FIRST TIMELINE GESTURES
  function wireTimelineGestures(syncHZoom, syncVZoom) {
    let lastTapTime = 0, lastTapKey = "";
    tlCanvas.addEventListener("pointerdown", (ev) => {
      tlCanvas.setPointerCapture(ev.pointerId);
      const rect = tlCanvas.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      TL_GESTURE.activePointers.set(ev.pointerId, { x, y });

      if (TL_GESTURE.activePointers.size === 2) {
        if (TL_GESTURE.block) { endBlockDrag(TL_GESTURE.block, true); TL_GESTURE.block = null; }
        const pts = Array.from(TL_GESTURE.activePointers.values());
        TL_GESTURE.mode = "pinch";
        TL_GESTURE.pinchStartDX = Math.max(12, Math.abs(pts[1].x - pts[0].x));
        TL_GESTURE.pinchStartDY = Math.max(12, Math.abs(pts[1].y - pts[0].y));
        TL_GESTURE.pinchStartHZoom = STATE.timelineZoom;
        TL_GESTURE.pinchStartVZoom = STATE.timelineVZoom;
        return;
      }

      if (STATE.timelineTool === "pan") {
        TL_GESTURE.mode = "pan";
        TL_GESTURE.startX = x;
        TL_GESTURE.startY = y;
        TL_GESTURE.startScrollX = STATE.timelineScrollX;
        TL_GESTURE.startScrollY = STATE.timelineScrollY;
        tlCanvas.style.cursor = "grabbing";
        return;
      }

      const bakeLocked = isEditingLocked();
      const hit = hitTestTimeline(x, y);
      const now = performance.now();

      if (hit.type === "edge" && STATE.timelineTool === "edit" && !bakeLocked) {
        TL_GESTURE.mode = "edge";
        TL_GESTURE.dragEdge = { charId: hit.char.id, leftIndex: hit.leftIndex, saved: false };
      } else if (hit.type === "phrase" || hit.type === "word") {
        STATE.activeCharacterId = hit.char.id;
        const range = {
          kind: hit.type,
          charId: hit.char.id,
          id: hit.item.id,
          start: hit.item.start,
          end: hit.item.end,
          label: hit.item.text.slice(0, 18)
        };
        STATE.selectionRange = range;
        STATE.playhead = hit.item.start;
        updateCharacterInspector();
        updateSelectionUI();
        updateTimecode();
        if (STATE.timelineTool === "edit" && !bakeLocked) {
          TL_GESTURE.mode = "block";
          TL_GESTURE.block = beginBlockDrag(hit.type, hit.item, x, ev.pointerType !== "mouse");
        } else TL_GESTURE.mode = "scrub";

        const key = `${hit.type}:${hit.item.id}`;
        if (now - lastTapTime < 340 && lastTapKey === key) {
          playSelectionRangeImmediate(range);
          lastTapTime = 0;
        } else {
          lastTapTime = now;
          lastTapKey = key;
        }
      } else if (hit.type === "segment") {
        STATE.activeCharacterId = hit.char.id;
        STATE.selectedSegment = { charId: hit.char.id, index: hit.index };
        const seg = hit.char.visemes[hit.index];
        const vObj = VISEME_BY_ID.get(seg.visemeId) || MASTER_VISEMES[0];
        const range = {
          kind: "viseme",
          charId: hit.char.id,
          id: seg.id,
          start: seg.start,
          end: seg.end,
          label: seg.word ? `${seg.word}:${vObj.code}` : vObj.code
        };
        STATE.selectionRange = range;
        STATE.playhead = snapTime(xToTime(x));
        if (STATE.playing) AUDIO_ENGINE.play(STATE.playhead);
        updateCharacterInspector();
        updateSegmentInspector();
        updateSelectionUI();
        updateTimecode();

        if (STATE.timelineTool === "edit" && !bakeLocked) {
          TL_GESTURE.mode = "reorder";
          TL_GESTURE.dragReorder = { charId: hit.char.id, index: hit.index, origX: x, saved: false };
        } else {
          TL_GESTURE.mode = "scrub";
        }

        const key = `seg:${hit.char.id}:${hit.index}`;
        if (now - lastTapTime < 340 && lastTapKey === key) {
          playSelectionRangeImmediate(range);
          lastTapTime = 0;
        } else {
          lastTapTime = now;
          lastTapKey = key;
        }
      } else {
        hidePopover();
        TL_GESTURE.mode = "scrub";
        STATE.playhead = snapTime(xToTime(x));
        if (STATE.playing) AUDIO_ENGINE.play(STATE.playhead);
        updateTimecode();
      }
    });

    tlCanvas.addEventListener("dblclick", (ev) => {
      const rect = tlCanvas.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      const hit = hitTestTimeline(x, y);
      if (hit.type === "phrase" || hit.type === "word") {
        playSelectionRangeImmediate({
          kind: hit.type,
          charId: hit.char.id,
          id: hit.item.id,
          start: hit.item.start,
          end: hit.item.end,
          label: hit.item.text.slice(0, 18)
        });
      } else if (hit.type === "segment") {
        const seg = hit.char.visemes[hit.index];
        const vObj = VISEME_BY_ID.get(seg.visemeId) || MASTER_VISEMES[0];
        playSelectionRangeImmediate({
          kind: "viseme",
          charId: hit.char.id,
          id: seg.id,
          start: seg.start,
          end: seg.end,
          label: seg.word ? `${seg.word}:${vObj.code}` : vObj.code
        });
      }
    });

    tlCanvas.addEventListener("pointermove", (ev) => {
      const rect = tlCanvas.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      if (TL_GESTURE.activePointers.has(ev.pointerId)) {
        TL_GESTURE.activePointers.set(ev.pointerId, { x, y });
      }
      const bakeLocked = isEditingLocked();
      if (!TL_GESTURE.mode) {
        if (STATE.timelineTool === "pan") { tlCanvas.style.cursor = "grab"; return; }
        const hit = hitTestTimeline(x, y);
        const editing = STATE.timelineTool === "edit" && !bakeLocked;
        tlCanvas.style.cursor = editing && hit.type === "edge" ? "ew-resize"
          : editing && hit.item ? (blockZone(hit.item, x, false) === "body" ? "grab" : "ew-resize") : "pointer";
        return;
      }
      if (TL_GESTURE.mode === "pinch" && TL_GESTURE.activePointers.size === 2) {
        const pts = Array.from(TL_GESTURE.activePointers.values());
        const curDX = Math.max(12, Math.abs(pts[1].x - pts[0].x));
        const curDY = Math.max(12, Math.abs(pts[1].y - pts[0].y));
        const dxRatio = curDX / TL_GESTURE.pinchStartDX;
        const dyRatio = curDY / TL_GESTURE.pinchStartDY;
        if (Math.abs(dxRatio - 1) > 0.04) syncHZoom(TL_GESTURE.pinchStartHZoom * dxRatio);
        if (Math.abs(dyRatio - 1) > 0.04) syncVZoom(TL_GESTURE.pinchStartVZoom * dyRatio);
      } else if (TL_GESTURE.mode === "block" && TL_GESTURE.block && !bakeLocked) {
        moveBlockDrag(TL_GESTURE.block, x);
      } else if (TL_GESTURE.mode === "pan") {
        const maxScrollX = Math.max(0, STATE.duration * STATE.timelineZoom - (tlWrap.clientWidth - TL_LEFT_GUTTER) + 80);
        STATE.timelineScrollX = clamp(TL_GESTURE.startScrollX - (x - TL_GESTURE.startX), 0, maxScrollX);
        const m = getTlMetrics();
        const maxScrollY = Math.max(0, m.yWave + m.waveH - tlWrap.clientHeight);
        STATE.timelineScrollY = clamp(TL_GESTURE.startScrollY - (y - TL_GESTURE.startY), 0, maxScrollY);
      } else if (TL_GESTURE.mode === "edge" && TL_GESTURE.dragEdge && !bakeLocked) {
        const char = STATE.characters.find((c) => c.id === TL_GESTURE.dragEdge.charId);
        if (!char) return;
        const i = TL_GESTURE.dragEdge.leftIndex;
        const left = char.visemes[i], right = char.visemes[i + 1];
        if (!left || !right) return;
        if (!TL_GESTURE.dragEdge.saved) { pushHistory(); TL_GESTURE.dragEdge.saved = true; }
        const rawT = snapTime(xToTime(x));
        const clampedT = clamp(rawT, left.start + 0.02, right.end - 0.02);
        left.end = Number(clampedT.toFixed(4));
        right.start = Number(clampedT.toFixed(4));
        updateSegmentInspector();
      } else if (TL_GESTURE.mode === "reorder" && TL_GESTURE.dragReorder && !bakeLocked) {
        const char = STATE.characters.find((c) => c.id === TL_GESTURE.dragReorder.charId);
        if (!char) return;
        const t = xToTime(x);
        const hit = getVisemeAt(char, t);
        if (hit.index !== TL_GESTURE.dragReorder.index && Math.abs(x - TL_GESTURE.dragReorder.origX) > 14) {
          if (!TL_GESTURE.dragReorder.saved) { pushHistory(); TL_GESTURE.dragReorder.saved = true; }
          const a = char.visemes[TL_GESTURE.dragReorder.index];
          const b = char.visemes[hit.index];
          if (a && b) {
            const tmpV = a.visemeId, tmpI = a.intensity, tmpW = a.word;
            a.visemeId = b.visemeId; a.intensity = b.intensity; a.word = b.word;
            b.visemeId = tmpV; b.intensity = tmpI; b.word = tmpW;
            TL_GESTURE.dragReorder.index = hit.index;
            TL_GESTURE.dragReorder.origX = x;
            STATE.selectedSegment = { charId: char.id, index: hit.index };
            updateSegmentInspector();
          }
        }
      } else if (TL_GESTURE.mode === "scrub" && x >= TL_LEFT_GUTTER) {
        STATE.playhead = snapTime(xToTime(x));
        if (STATE.playing) AUDIO_ENGINE.play(STATE.playhead);
        updateTimecode();
      }
    });

    const endPointer = (ev) => {
      TL_GESTURE.activePointers.delete(ev.pointerId);
      if (TL_GESTURE.block) { endBlockDrag(TL_GESTURE.block, ev.type === "pointercancel"); TL_GESTURE.block = null; }
      if (TL_GESTURE.activePointers.size === 0) {
        TL_GESTURE.mode = null;
        TL_GESTURE.dragEdge = null;
        TL_GESTURE.dragReorder = null;
        if (STATE.timelineTool === "pan") tlCanvas.style.cursor = "grab";
      }
    };
    tlCanvas.addEventListener("pointerup", endPointer);
    tlCanvas.addEventListener("pointercancel", endPointer);

    tlCanvas.addEventListener("wheel", (ev) => {
      ev.preventDefault();
      if (ev.ctrlKey || ev.metaKey) syncHZoom(STATE.timelineZoom * (ev.deltaY < 0 ? 1.15 : 0.87));
      else if (ev.altKey) syncVZoom(STATE.timelineVZoom + (ev.deltaY < 0 ? 0.1 : -0.1));
      else STATE.timelineScrollX = clamp(STATE.timelineScrollX + (Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY), 0, maxScrollX());
    }, { passive: false });

  }
