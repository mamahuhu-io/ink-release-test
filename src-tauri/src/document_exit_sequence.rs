//! Ordered prepare/commit acknowledgments; no window may discard before all agree.
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum Step {
    Prepare(String),
    Commit(String),
    Done,
    Ignored,
}
pub(crate) struct Sequence {
    labels: Vec<String>,
    position: usize,
    committing: bool,
}
impl Sequence {
    pub fn new(mut labels: Vec<String>) -> Self {
        labels.sort();
        labels.dedup();
        Self {
            labels,
            position: 0,
            committing: false,
        }
    }
    pub fn current(&self) -> Step {
        match self.labels.get(self.position) {
            Some(label) if self.committing => Step::Commit(label.clone()),
            Some(label) => Step::Prepare(label.clone()),
            None => Step::Done,
        }
    }
    pub fn accepts(&self, label: &str, committing: bool) -> bool {
        self.committing == committing
            && self
                .labels
                .get(self.position)
                .is_some_and(|current| current == label)
    }
    pub fn acknowledge(&mut self, label: &str, committing: bool) -> Step {
        if !self.accepts(label, committing) {
            return Step::Ignored;
        }
        self.position += 1;
        if self.position == self.labels.len() && !self.committing {
            self.position = 0;
            self.committing = true;
        }
        self.current()
    }
    pub fn contains_all(&self, labels: &[String]) -> bool {
        labels.iter().all(|label| self.labels.contains(label))
    }
}
#[derive(Default)]
pub(crate) struct Coordinator {
    request: Option<Request>,
}
struct Request {
    id: u64,
    sequence: Sequence,
}
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum Decision {
    Ignore,
    Cancel,
    Advance(Step),
}
impl Coordinator {
    pub fn begin(&mut self, labels: Vec<String>) -> Option<(u64, Step)> {
        use std::sync::atomic::{AtomicU64, Ordering};
        static NEXT: AtomicU64 = AtomicU64::new(1);
        if self.request.is_some() {
            return None;
        }
        let id = NEXT.fetch_add(1, Ordering::Relaxed);
        let sequence = Sequence::new(labels);
        let first = sequence.current();
        self.request = Some(Request { id, sequence });
        Some((id, first))
    }
    pub fn current(&self, id: u64) -> bool {
        self.request.as_ref().is_some_and(|r| r.id == id)
    }
    pub fn cancel(&mut self, id: u64) -> bool {
        if !self.current(id) {
            return false;
        }
        self.request = None;
        true
    }
    pub fn acknowledge(
        &mut self,
        id: u64,
        window: &str,
        committing: bool,
        saved: bool,
    ) -> Decision {
        let Some(request) = self
            .request
            .as_mut()
            .filter(|r| r.id == id && r.sequence.accepts(window, committing))
        else {
            return Decision::Ignore;
        };
        if !saved {
            return Decision::Cancel;
        }
        Decision::Advance(request.sequence.acknowledge(window, committing))
    }
    pub fn finish(&mut self, id: u64, labels: &[String]) -> Result<bool, String> {
        let Some(request) = self.request.as_ref().filter(|r| r.id == id) else {
            return Ok(false);
        };
        if request.sequence.current() != Step::Done {
            return Err("DOCUMENT_EXIT_NOT_COMMITTED".into());
        }
        if !request.sequence.contains_all(labels) {
            return Err("DOCUMENT_EXIT_NEW_WINDOW".into());
        }
        self.request = None;
        Ok(true)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn serializes_every_window_and_commits_only_after_all_prepare() {
        let mut sequence = Sequence::new(vec!["main".into(), "document-1".into()]);
        assert_eq!(sequence.current(), Step::Prepare("document-1".into()));
        assert_eq!(sequence.acknowledge("main", false), Step::Ignored);
        assert_eq!(
            sequence.acknowledge("document-1", false),
            Step::Prepare("main".into())
        );
        assert_eq!(sequence.acknowledge("document-1", false), Step::Ignored);
        assert_eq!(sequence.acknowledge("main", true), Step::Ignored);
        assert_eq!(
            sequence.acknowledge("main", false),
            Step::Commit("document-1".into())
        );
        assert_eq!(
            sequence.acknowledge("document-1", true),
            Step::Commit("main".into())
        );
        assert_eq!(sequence.acknowledge("main", true), Step::Done);
        assert_eq!(sequence.acknowledge("main", true), Step::Ignored);
    }
    #[test]
    fn new_windows_are_not_implicitly_approved() {
        let sequence = Sequence::new(vec!["main".into()]);
        assert!(!sequence.accepts("settings", false));
        assert!(!sequence.contains_all(&["main".into(), "document-new".into()]));
        assert!(Sequence::new(vec![]).contains_all(&[]));
    }
    #[test]
    fn request_identity_and_foreign_cancellation_cannot_change_an_active_exit() {
        let mut coordinator = Coordinator::default();
        assert!(!coordinator.current(1));
        assert!(!coordinator.cancel(1));
        let (id, _) = coordinator.begin(vec!["main".into()]).unwrap();
        assert!(coordinator.begin(vec!["document-other".into()]).is_none());
        assert_eq!(
            coordinator.acknowledge(id, "settings", false, false),
            Decision::Ignore
        );
        assert_eq!(
            coordinator.acknowledge(id + 1, "main", false, false),
            Decision::Ignore
        );
        assert!(!coordinator.cancel(id + 1));
        assert!(coordinator.current(id));
        assert_eq!(
            coordinator.acknowledge(id, "main", false, false),
            Decision::Cancel
        );
        assert!(coordinator.cancel(id));
        assert!(!coordinator.cancel(id));
        assert_eq!(
            coordinator.acknowledge(id, "main", false, true),
            Decision::Ignore
        );
        assert!(!coordinator.finish(id, &[]).unwrap());
    }
    #[test]
    fn finish_requires_every_phase_and_refuses_new_editors() {
        let mut coordinator = Coordinator::default();
        let (id, first) = coordinator.begin(vec!["main".into()]).unwrap();
        assert_eq!(first, Step::Prepare("main".into()));
        assert_eq!(
            coordinator.finish(id, &[]).unwrap_err(),
            "DOCUMENT_EXIT_NOT_COMMITTED"
        );
        assert_eq!(
            coordinator.acknowledge(id, "main", false, true),
            Decision::Advance(Step::Commit("main".into()))
        );
        assert_eq!(
            coordinator.acknowledge(id, "main", false, true),
            Decision::Ignore
        );
        assert_eq!(
            coordinator.acknowledge(id, "main", true, true),
            Decision::Advance(Step::Done)
        );
        assert_eq!(
            coordinator
                .finish(id, &["document-new".into()])
                .unwrap_err(),
            "DOCUMENT_EXIT_NEW_WINDOW"
        );
        assert!(coordinator.current(id));
        assert!(coordinator.finish(id, &["main".into()]).unwrap());
        assert!(!coordinator.current(id));
        let (next, _) = coordinator.begin(vec![]).unwrap();
        assert!(next > id);
        assert!(coordinator.finish(next, &[]).unwrap());
    }
}
