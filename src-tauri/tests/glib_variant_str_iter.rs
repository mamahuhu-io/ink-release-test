#![cfg(target_os = "linux")]

use glib::prelude::*;
fn values() -> glib::Variant {
    vec!["alpha", "中文", "", "omega"].to_variant()
}
#[test]
fn next_case() {
    let v = values();
    let mut i = v.array_iter_str().unwrap();
    assert_eq!(i.next(), Some("alpha"));
    assert_eq!(i.next(), Some("中文"));
    assert_eq!(i.next(), Some(""));
    assert_eq!(i.next(), Some("omega"));
    assert_eq!(i.next(), None);
}
#[test]
fn last_case() {
    let v = values();
    assert_eq!(v.array_iter_str().unwrap().last(), Some("omega"));
}
#[test]
fn nth_case() {
    let v = values();
    assert_eq!(v.array_iter_str().unwrap().nth(1), Some("中文"));
}
#[test]
fn next_back_case() {
    let v = values();
    let mut i = v.array_iter_str().unwrap();
    assert_eq!(i.next_back(), Some("omega"));
    assert_eq!(i.next_back(), Some(""));
    assert_eq!(i.next_back(), Some("中文"));
    assert_eq!(i.next_back(), Some("alpha"));
    assert_eq!(i.next_back(), None);
}
#[test]
fn nth_back_case() {
    let v = values();
    assert_eq!(v.array_iter_str().unwrap().nth_back(2), Some("中文"));
}
#[test]
fn mixed_and_empty_case() {
    let v = values();
    let mut i = v.array_iter_str().unwrap();
    assert_eq!(i.next(), Some("alpha"));
    assert_eq!(i.next_back(), Some("omega"));
    assert_eq!(i.len(), 2);
    assert_eq!(i.collect::<Vec<_>>(), vec!["中文", ""]);
    let empty: Vec<&str> = vec![];
    let v = empty.to_variant();
    assert_eq!(v.array_iter_str().unwrap().next(), None);
}
