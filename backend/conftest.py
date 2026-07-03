"""
conftest.py — pytest configuration for Mnemora test suite
Place this in the same directory as test_mnemora.py
"""
import pytest

def pytest_configure(config):
    config.addinivalue_line("markers", "slow: mark test as slow (skipped with -m 'not slow')")
    config.addinivalue_line("markers", "ml: mark test as requiring ML models")
    config.addinivalue_line("markers", "integration: mark test as requiring live server")

def pytest_collection_modifyitems(config, items):
    """Auto-mark performance tests as slow."""
    for item in items:
        if "Performance" in item.nodeid:
            item.add_marker(pytest.mark.slow)
        if "Embedding" in item.nodeid or "CrossEncoder" in item.nodeid:
            item.add_marker(pytest.mark.ml)
